// Admin API (/api/admin): login (JWT), Bearer tokens, forgot password, editing, history,
// media (incl. image resizing) and users.
// Needs a migrated, seeded database at DATABASE_URL (npm run db:setup).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { SignJWT } from 'jose';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { closePools, pool } from '../src/db/pool.js';
import { hashPassword } from '../src/admin/passwords.js';
import { createToken } from '../src/admin/session.js';
import { outbox } from '../src/mail.js';

const H = { 'X-Hatsoff-Admin': '1' };
const ADMIN = { email: 'test-admin@example.com', password: 'test-admin-password-1', name: 'Test Admin', role: 'admin' };
const EDITOR = { email: 'test-editor@example.com', password: 'test-editor-password-1', name: 'Test Editor', role: 'editor' };
const NEW_USER = 'test-new-user@example.com';
const RESET = { email: 'test-reset@example.com', password: 'test-reset-password-1', name: 'Test Reset', role: 'editor' };
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mNk+M9QzwAEjDAGNzYAAPeXBALTt1XXAAAAAElFTkSuQmCC',
  'base64'
);

const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hatsoff-media-'));
// A fresh app per test keeps the login rate limit (10 per 15 minutes) from adding up across tests.
const newApp = () => createApp({ mediaDir });
const q = async (sql, params) => (await pool.query(sql, params)).rows;
const decode = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Emails go to the outbox in tests (src/mail.js). Waits for one to `to`, sent after index `from`. */
async function waitForEmail(to, from, subject = /./) {
  for (let i = 0; i < 60; i++) {
    const found = outbox.slice(from).find((m) => m.to === to && subject.test(m.subject));
    if (found) return found;
    await sleep(50);
  }
  return null;
}
const tokenIn = (mail) => /#token=([A-Za-z0-9_-]+)/.exec(mail?.text || '')?.[1];

async function removeTestUsers() {
  await q(`DELETE FROM admin_users WHERE email LIKE 'test-%@example.com'`);
}

async function addUser(u) {
  await q(
    `INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)`,
    [u.email, u.name, u.role, await hashPassword(u.password)]
  );
}

/** A supertest agent (keeps cookies) that is logged in as `user`. */
async function loginAs(app, user) {
  const agent = request.agent(app);
  await agent.post('/api/admin/login').set(H).send({ email: user.email, password: user.password }).expect(200);
  return agent;
}

before(async () => {
  await removeTestUsers();
  await addUser(ADMIN);
  await addUser(EDITOR);
  await addUser(RESET);
});

after(async () => {
  await removeTestUsers();
  fs.rmSync(mediaDir, { recursive: true, force: true });
  await closePools();
});

// ---------------------------------------------------------------- logging in

test('changes to /api/admin need the X-Hatsoff-Admin header (blocks cross-site form posts)', async () => {
  const res = await request(newApp()).post('/api/admin/login').send({ email: ADMIN.email, password: ADMIN.password }).expect(403);
  assert.match(res.body.error.message, /X-Hatsoff-Admin/);
});

test('a wrong password and an unknown email get the same answer', async () => {
  const app = newApp();
  const a = await request(app).post('/api/admin/login').set(H).send({ email: ADMIN.email, password: 'wrong-password' }).expect(401);
  const b = await request(app).post('/api/admin/login').set(H).send({ email: 'nobody@example.com', password: 'wrong-password' }).expect(401);
  assert.equal(a.body.error.message, 'Wrong email or password');
  assert.equal(b.body.error.message, a.body.error.message);
});

test('logging in sets an HttpOnly, SameSite=Strict session cookie limited to /api/admin', async () => {
  const res = await request(newApp())
    .post('/api/admin/login')
    .set(H)
    .send({ email: ADMIN.email.toUpperCase(), password: ADMIN.password })
    .expect(200);
  const cookie = res.headers['set-cookie'].find((c) => c.startsWith('hatsoff_admin='));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.match(cookie, /Path=\/api\/admin/);
  assert.equal(res.body.user.email, ADMIN.email);
  assert.equal(res.body.user.passwordHash, undefined);
  assert.equal(res.body.user.password_hash, undefined);

  // The cookie holds a standard JWT: header.payload.signature, HS256, 12 hours.
  const [header, payload, signature] = decodeURIComponent(cookie.split(';')[0].slice('hatsoff_admin='.length)).split('.');
  assert.deepEqual(decode(header), { alg: 'HS256', typ: 'JWT' });
  const claims = decode(payload);
  assert.equal(claims.iss, 'hatsoff-website');
  assert.equal(claims.aud, 'hatsoff-admin');
  assert.equal(claims.sub, String(res.body.user.id));
  assert.ok(Number.isInteger(claims.sv));
  assert.equal(claims.exp - claims.iat, 12 * 3600);
  assert.ok(signature.length >= 43);
  assert.deepEqual(Object.keys(claims).sort(), ['aud', 'exp', 'iat', 'iss', 'sub', 'sv'], 'nothing else (no email, role or password) in the token');
});

// ---------------------------------------------------------------- JWT for API tools

test('POST /token gives a Bearer JWT that works without the cookie or the X-Hatsoff-Admin header', async () => {
  const app = newApp();
  const res = await request(app).post('/api/admin/token').send({ email: EDITOR.email, password: EDITOR.password }).expect(200);
  assert.equal(res.body.token_type, 'Bearer');
  assert.equal(res.body.expires_in, 12 * 3600);
  assert.equal(res.body.user.email, EDITOR.email);
  assert.equal(res.headers['set-cookie'], undefined, 'API tools get no cookie');
  const auth = bearer(res.body.access_token);

  const me = await request(app).get('/api/admin/me').set(auth).expect(200);
  assert.equal(me.body.user.email, EDITOR.email);
  const [before] = await q(`SELECT value FROM site_settings WHERE key = 'header_cta_label'`);
  await request(app).put('/api/admin/tables/site_settings/rows/header_cta_label').set(auth).send({ value: 'Bearer test' }).expect(200);
  await request(app).put('/api/admin/tables/site_settings/rows/header_cta_label').set(auth).send({ value: before.value }).expect(200);
  await request(app).get('/api/admin/users').set(auth).expect(403); // roles still apply

  await request(app).post('/api/admin/token').send({ email: EDITOR.email, password: 'wrong-password' }).expect(401);
});

test('forged, tampered, expired and "alg: none" tokens are refused', async () => {
  const app = newApp();
  const { body } = await request(app).post('/api/admin/token').send({ email: EDITOR.email, password: EDITOR.password }).expect(200);
  const [h, p, sig] = body.access_token.split('.');
  const claims = decode(p);
  const [admin] = await q('SELECT id, session_version FROM admin_users WHERE email = $1', [ADMIN.email]);
  const attempts = {
    'tampered (pretends to be the admin)': `${h}.${b64({ ...claims, sub: String(admin.id), sv: admin.session_version })}.${sig}`,
    'alg: none': `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.`,
    'signed with another secret': await new SignJWT({ sv: claims.sv })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuer(claims.iss)
      .setAudience(claims.aud)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode('another-secret-another-secret-another-secret')),
    expired: await createToken({ id: Number(claims.sub), session_version: claims.sv }, { expiresAt: Math.floor(Date.now() / 1000) - 60 }),
    garbage: 'not-a-jwt',
  };
  for (const [name, token] of Object.entries(attempts)) {
    const res = await request(app).get('/api/admin/me').set(bearer(token));
    assert.equal(res.status, 401, `${name}: must be refused`);
    assert.match(res.headers['www-authenticate'] || '', /^Bearer/, `${name}: WWW-Authenticate header`);
  }
  await request(app).get('/api/admin/me').set(bearer(body.access_token)).expect(200); // the genuine one still works
});

test("logging out with a Bearer token ends it, and the user's other tokens", async () => {
  const app = newApp();
  const login = () => request(app).post('/api/admin/token').send({ email: EDITOR.email, password: EDITOR.password });
  const first = (await login()).body.access_token;
  const second = (await login()).body.access_token;
  await request(app).post('/api/admin/logout').set(bearer(first)).expect(200);
  await request(app).get('/api/admin/me').set(bearer(first)).expect(401);
  await request(app).get('/api/admin/me').set(bearer(second)).expect(401);
});

test('a Basic login added by a proxy (staging) neither replaces the cookie nor skips the header check', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const basic = { Authorization: 'Basic aGF0c29mZjpwYXNzd29yZA==' };
  await agent.get('/api/admin/me').set(basic).expect(200);
  await agent.put('/api/admin/tables/site_settings/rows/header_cta_label').set(basic).send({ value: 'x' }).expect(403);
});

// ---------------------------------------------------------------- forgot password

test('forgot password: the same answer whether or not the email has an account; only a hash is stored', async () => {
  const app = newApp();
  const from = outbox.length;
  const unknown = await request(app).post('/api/admin/password/forgot').set(H).send({ email: 'nobody@example.com' }).expect(200);
  const known = await request(app).post('/api/admin/password/forgot').set(H).send({ email: EDITOR.email.toUpperCase() }).expect(200);
  assert.deepEqual(unknown.body, known.body);

  const mail = await waitForEmail(EDITOR.email, from);
  assert.ok(mail, 'the editor gets an email');
  assert.match(mail.subject, /Reset your HATSOFF admin password/);
  assert.match(mail.text, /\/admin\/reset-password#token=[A-Za-z0-9_-]{43}\s/);
  assert.match(mail.html, /Choose a new password/);
  await sleep(150);
  assert.equal(outbox.slice(from).filter((m) => m.to === 'nobody@example.com').length, 0, 'no email for unknown addresses');

  const [row] = await q('SELECT password_reset_hash, password_reset_expires_at FROM admin_users WHERE email = $1', [EDITOR.email]);
  assert.match(row.password_reset_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(row.password_reset_hash, tokenIn(mail));
  const minutes = (new Date(row.password_reset_expires_at) - Date.now()) / 60000;
  assert.ok(minutes > 58 && minutes <= 60, 'valid for 60 minutes');
});

test('the emailed link sets a new password once, logs out everywhere, and the owner is told', async () => {
  const app = newApp();
  const laptop = await loginAs(app, RESET);
  const from = outbox.length;
  await request(app).post('/api/admin/password/forgot').set(H).send({ email: RESET.email }).expect(200);
  const token = tokenIn(await waitForEmail(RESET.email, from));
  assert.ok(token);

  await request(app).post('/api/admin/password/reset').set(H).send({ token, password: 'short' }).expect(400);
  await request(app).post('/api/admin/password/reset').set(H).send({ token: 'abc', password: 'new-password-123' }).expect(400);
  await request(app).post('/api/admin/password/reset').set(H).send({ token, password: 'new-reset-password-1' }).expect(200);

  await laptop.get('/api/admin/me').set(H).expect(401); // logged out everywhere
  await request(app).post('/api/admin/login').set(H).send({ email: RESET.email, password: RESET.password }).expect(401);
  await request(app).post('/api/admin/login').set(H).send({ email: RESET.email, password: 'new-reset-password-1' }).expect(200);
  const again = await request(app).post('/api/admin/password/reset').set(H).send({ token, password: 'another-password-1' }).expect(400);
  assert.match(again.body.error.message, /invalid, has already been used or has expired/);
  assert.ok(await waitForEmail(RESET.email, from, /password was changed/), 'the owner gets a "password changed" email');
  RESET.password = 'new-reset-password-1';
});

test('at most one email a minute; expired links, deactivated users and later password changes end a link', async () => {
  const app = newApp();
  const ask = () => request(app).post('/api/admin/password/forgot').set(H).send({ email: RESET.email }).expect(200);
  const allow = () => q('UPDATE admin_users SET password_reset_sent_at = NULL WHERE email = $1', [RESET.email]);
  const reset = (token) => request(app).post('/api/admin/password/reset').set(H).send({ token, password: 'whatever-password-1' });

  // one email a minute
  await allow();
  let from = outbox.length;
  await ask();
  const first = tokenIn(await waitForEmail(RESET.email, from));
  await ask();
  await sleep(200);
  assert.equal(outbox.slice(from).filter((m) => m.to === RESET.email).length, 1, 'the second request within a minute sends nothing');

  // expired
  await q(`UPDATE admin_users SET password_reset_expires_at = now() - interval '1 minute' WHERE email = $1`, [RESET.email]);
  await reset(first).expect(400);

  // changed another way (an admin sets a new password) → the link stops working
  await allow();
  from = outbox.length;
  await ask();
  const second = tokenIn(await waitForEmail(RESET.email, from));
  const admin = await loginAs(app, ADMIN);
  const [row] = await q('SELECT id FROM admin_users WHERE email = $1', [RESET.email]);
  await admin.post(`/api/admin/users/${row.id}/password`).set(H).send({ password: 'set-by-admin-123' }).expect(200);
  await reset(second).expect(400);

  // deactivated: an existing link stops working and no new email is sent
  await allow();
  from = outbox.length;
  await ask();
  const third = tokenIn(await waitForEmail(RESET.email, from));
  await admin.put(`/api/admin/users/${row.id}`).set(H).send({ isActive: false }).expect(200);
  await reset(third).expect(400);
  await allow();
  from = outbox.length;
  await ask();
  await sleep(200);
  assert.equal(outbox.slice(from).length, 0, 'no email for a deactivated account');
});

test('asking for reset links is rate-limited (5 per 15 minutes per IP address)', async () => {
  const app = newApp();
  for (let i = 0; i < 5; i++) await request(app).post('/api/admin/password/forgot').set(H).send({ email: 'nobody@example.com' }).expect(200);
  await request(app).post('/api/admin/password/forgot').set(H).send({ email: 'nobody@example.com' }).expect(429);
});

test('after 10 attempts in 15 minutes, logging in is paused', async () => {
  const app = newApp();
  for (let i = 0; i < 10; i++) {
    await request(app).post('/api/admin/login').set(H).send({ email: ADMIN.email, password: 'wrong-password' }).expect(401);
  }
  const res = await request(app).post('/api/admin/login').set(H).send({ email: ADMIN.email, password: ADMIN.password }).expect(429);
  assert.match(res.body.error.message, /Too many login attempts/);
});

test('without a valid session everything else is refused', async () => {
  const app = newApp();
  await request(app).get('/api/admin/me').set(H).expect(401);
  await request(app).get('/api/admin/tables').set(H).expect(401);
  await request(app).get('/api/admin/me').set(H).set('Cookie', 'hatsoff_admin=eyJ1aWQiOjF9.forged').expect(401);
});

test('/me returns the user; admin responses are never cached', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const res = await agent.get('/api/admin/me').set(H).expect(200);
  assert.equal(res.body.user.email, EDITOR.email);
  assert.equal(res.body.user.role, 'editor');
  assert.equal(res.body.environment, 'development');
  assert.match(res.headers['cache-control'], /no-store/);
});

test('logging out ends the session on the server, so a copy of the cookie stops working', async () => {
  const app = newApp();
  const login = await request(app).post('/api/admin/login').set(H).send({ email: EDITOR.email, password: EDITOR.password }).expect(200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  await request(app).get('/api/admin/me').set(H).set('Cookie', cookie).expect(200);
  await request(app).post('/api/admin/logout').set(H).set('Cookie', cookie).expect(200);
  await request(app).get('/api/admin/me').set(H).set('Cookie', cookie).expect(401);
});

// ---------------------------------------------------------------- editing content

test('/tables describes every editable table and its fields', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const res = await agent.get('/api/admin/tables').set(H).expect(200);
  const names = res.body.map((t) => t.name);
  for (const t of ['pages', 'page_sections', 'section_items', 'home_highlights', 'nav_links', 'site_settings', 'contact_details', 'news_items']) {
    assert.ok(names.includes(t), `${t} is listed`);
  }
  assert.ok(!names.includes('admin_users') && !names.includes('change_history'), 'private tables are not editable');
  const pages = res.body.find((t) => t.name === 'pages');
  const slug = pages.columns.find((c) => c.name === 'slug');
  assert.equal(slug.required, true);
  assert.equal(pages.columns.find((c) => c.name === 'banner_image_url').kind, 'image');
  const sections = res.body.find((t) => t.name === 'page_sections');
  assert.ok(sections.columns.find((c) => c.name === 'section_type').choices.includes('gallery'));
  assert.equal(sections.columns.find((c) => c.name === 'page_id').kind, 'relation');
});

test('an edit goes live on the public API, is recorded with who made it, and can be undone', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const [fax] = await q(`SELECT id, value FROM contact_details WHERE label = 'Fax'`);

  const saved = await agent.put(`/api/admin/tables/contact_details/rows/${fax.id}`).set(H).send({ value: 'TEST-FAX-123' }).expect(200);
  assert.equal(saved.body.value, 'TEST-FAX-123');
  const site = await request(newApp()).get('/api/site').expect(200);
  assert.ok(site.body.contact.some((c) => c.value === 'TEST-FAX-123'));

  const history = await agent.get(`/api/admin/history?table=contact_details&rowKey=${fax.id}&limit=1`).set(H).expect(200);
  assert.equal(history.body[0].who, EDITOR.email);
  assert.equal(history.body[0].action, 'UPDATE');
  assert.match(history.body[0].summary, /TEST-FAX-123/);

  const undo = await agent.post(`/api/admin/history/${history.body[0].id}/undo`).set(H).expect(200);
  assert.match(undo.body.message, /Undid change/i);
  const [after] = await q('SELECT value FROM contact_details WHERE id = $1', [fax.id]);
  assert.equal(after.value, fax.value);
});

test('wrong input is refused with a message per field', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const missing = await agent.post('/api/admin/tables/pages/rows').set(H).send({ slug: 'test-page' }).expect(400);
  assert.ok(missing.body.error.details.some((d) => d.field === 'title' && /required/.test(d.message)));

  const [page] = await q(`SELECT id FROM pages WHERE slug = 'facilities'`);
  const badSlug = await agent.put(`/api/admin/tables/pages/rows/${page.id}`).set(H).send({ slug: 'Bad Slug!' }).expect(400);
  assert.doesNotMatch(badSlug.body.error.message, /pages_slug_check/, 'no raw database names in messages');

  const dup = await agent.put(`/api/admin/tables/pages/rows/${page.id}`).set(H).send({ slug: 'home' }).expect(400);
  assert.match(dup.body.error.message, /already/i);

  const badType = await agent.put(`/api/admin/tables/page_sections/rows/1`).set(H).send({ section_type: 'carousel' }).expect(400);
  assert.match(badType.body.error.message, /must be one of/);

  await agent.get('/api/admin/tables/admin_users/rows').set(H).expect(404);
  await agent.put('/api/admin/tables/pages/rows/999999999').set(H).send({ title: 'x' }).expect(404);
});

test('site settings are addressed by their key', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const [before] = await q(`SELECT value FROM site_settings WHERE key = 'header_cta_label'`);
  await agent.put('/api/admin/tables/site_settings/rows/header_cta_label').set(H).send({ value: 'Test label' }).expect(200);
  const site = await request(newApp()).get('/api/site').expect(200);
  assert.equal(site.body.settings.header_cta_label, 'Test label');
  await agent.put('/api/admin/tables/site_settings/rows/header_cta_label').set(H).send({ value: before.value }).expect(200);
});

test('a change without the X-Hatsoff-Admin header is refused even with a valid session', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  await agent.put('/api/admin/tables/site_settings/rows/header_cta_label').send({ value: 'Forged' }).expect(403);
});

test('create, delete and undo the delete (one save can be undone as a whole)', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const created = await agent
    .post('/api/admin/tables/news_items/rows')
    .set(H)
    .send({ title: 'Test news item', url: 'https://example.com/news', sort_order: 999, is_active: false })
    .expect(201);
  assert.ok(created.body.id);

  const del = await agent.delete(`/api/admin/tables/news_items/rows/${created.body.id}`).set(H).expect(200);
  assert.ok(del.body.txid);
  assert.equal((await q('SELECT count(*)::int AS n FROM news_items WHERE id = $1', [created.body.id]))[0].n, 0);

  await agent.post(`/api/admin/history/transactions/${del.body.txid}/undo`).set(H).expect(200);
  const [back] = await q('SELECT title FROM news_items WHERE id = $1', [created.body.id]);
  assert.equal(back.title, 'Test news item');

  await agent.delete(`/api/admin/tables/news_items/rows/${created.body.id}`).set(H).expect(200);
});

test('the dashboard summary counts rows and lists recent changes', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const res = await agent.get('/api/admin/summary').set(H).expect(200);
  assert.ok(res.body.counts.pages > 0);
  assert.ok(Array.isArray(res.body.recentChanges));
});

// ---------------------------------------------------------------- media

test('uploads: real images are stored without overwriting; fake images, SVG and other types are refused', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const first = await agent.post('/api/admin/media').set(H).attach('file', PNG, 'Test Photo.png').expect(201);
  assert.equal(first.body.path, '/media/images/test-photo.png');
  assert.ok(fs.existsSync(path.join(mediaDir, 'images', 'test-photo.png')));

  const second = await agent.post('/api/admin/media').set(H).attach('file', PNG, 'Test Photo.png').expect(201);
  assert.equal(second.body.path, '/media/images/test-photo-2.png', 'an existing file is never overwritten');

  const fake = await agent.post('/api/admin/media').set(H).attach('file', Buffer.from('<script>alert(1)</script>'), 'evil.png').expect(400);
  assert.match(fake.body.error.message, /not a real/);
  await agent.post('/api/admin/media').set(H).attach('file', Buffer.from('<svg onload="alert(1)"/>'), 'x.svg').expect(400);
  await agent.post('/api/admin/media').set(H).attach('file', Buffer.from('MZ'), 'tool.exe').expect(400);
  await agent.post('/api/admin/media').set(H).attach('file', PNG, '../../escape.png').expect(201);
  assert.ok(!fs.existsSync(path.join(mediaDir, '..', 'escape.png')), 'file names cannot climb out of the media folder');

  const list = await agent.get('/api/admin/media').set(H).expect(200);
  assert.ok(list.body.some((f) => f.path === '/media/images/test-photo-2.png' && f.type === 'images'));
});

test('uploaded photos are made web-sized: upright, at most 2000 px, without camera/GPS data', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  // A 3000×2400 "phone photo" stored sideways (EXIF orientation 6) with camera details.
  const photo = await sharp({ create: { width: 3000, height: 2400, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } })
    .jpeg({ quality: 95 })
    .withExif({ IFD0: { Make: 'TestCam', Model: 'Pocket 1' } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  const input = await sharp(photo).metadata();
  assert.ok(input.exif && input.orientation === 6, 'the test photo really has camera data and is sideways');

  const res = await agent.post('/api/admin/media').set(H).attach('file', photo, 'Phone Photo.JPG').expect(201);
  assert.equal(res.body.path, '/media/images/phone-photo.jpg');
  assert.equal(res.body.resized, true);
  assert.deepEqual([res.body.originalWidth, res.body.originalHeight], [2400, 3000], 'measured upright');
  assert.deepEqual([res.body.width, res.body.height], [1600, 2000]);
  assert.ok(res.body.size < res.body.originalSize / 2);

  const stored = await sharp(fs.readFileSync(path.join(mediaDir, 'images', 'phone-photo.jpg'))).metadata();
  assert.deepEqual([stored.width, stored.height, stored.format], [1600, 2000, 'jpeg']);
  assert.equal(stored.exif, undefined, 'camera/GPS data removed');
  assert.equal(stored.orientation, undefined, 'already upright');
});

test('small photos, GIFs and PDFs are stored exactly as uploaded', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  const gif = await sharp({ create: { width: 2500, height: 100, channels: 3, background: '#b3cb15' } }).gif().toBuffer();
  const g = await agent.post('/api/admin/media').set(H).attach('file', gif, 'banner.gif').expect(201);
  assert.equal(g.body.resized, false);
  assert.ok(fs.readFileSync(path.join(mediaDir, 'images', 'banner.gif')).equals(gif));

  const pdf = Buffer.from('%PDF-1.4\n% test\n');
  const d = await agent.post('/api/admin/media').set(H).attach('file', pdf, 'Brochure.pdf').expect(201);
  assert.equal(d.body.path, '/media/pdf/brochure.pdf');
  assert.equal(d.body.resized, undefined);
  assert.ok(fs.readFileSync(path.join(mediaDir, 'pdf', 'brochure.pdf')).equals(pdf));
});

// ---------------------------------------------------------------- users

test('editors cannot manage users', async () => {
  const agent = await loginAs(newApp(), EDITOR);
  await agent.get('/api/admin/users').set(H).expect(403);
  await agent.post('/api/admin/users').set(H).send({ email: NEW_USER, name: 'X', password: 'long-enough-password' }).expect(403);
});

test('admins add users; short passwords and duplicate emails are refused', async () => {
  const agent = await loginAs(newApp(), ADMIN);
  const short = await agent.post('/api/admin/users').set(H).send({ email: NEW_USER, name: 'New User', password: 'short' }).expect(400);
  assert.match(short.body.error.message, /12/);
  const created = await agent
    .post('/api/admin/users')
    .set(H)
    .send({ email: NEW_USER.toUpperCase(), name: 'New User', password: 'new-user-password-1' })
    .expect(201);
  assert.equal(created.body.email, NEW_USER);
  assert.equal(created.body.role, 'editor');
  const dup = await agent.post('/api/admin/users').set(H).send({ email: NEW_USER, name: 'Again', password: 'new-user-password-1' }).expect(400);
  assert.match(dup.body.error.message, /already/i);
  const list = await agent.get('/api/admin/users').set(H).expect(200);
  assert.ok(list.body.some((u) => u.email === NEW_USER));
  assert.ok(list.body.every((u) => u.passwordHash === undefined && u.password_hash === undefined));
});

test('admins cannot lock themselves out or remove the last admin', async () => {
  const agent = await loginAs(newApp(), ADMIN);
  const me = (await agent.get('/api/admin/me').set(H).expect(200)).body.user;
  await agent.put(`/api/admin/users/${me.id}`).set(H).send({ isActive: false }).expect(400);
  await agent.put(`/api/admin/users/${me.id}`).set(H).send({ role: 'editor' }).expect(400);
  await agent.put('/api/admin/users/999999999').set(H).send({ name: 'Nobody' }).expect(404);
});

test('deactivating a user or changing their role ends their open sessions', async () => {
  const app = newApp();
  const admin = await loginAs(app, ADMIN);
  const editor = await loginAs(app, EDITOR);
  const [row] = await q('SELECT id FROM admin_users WHERE email = $1', [EDITOR.email]);

  await admin.put(`/api/admin/users/${row.id}`).set(H).send({ isActive: false }).expect(200);
  await editor.get('/api/admin/me').set(H).expect(401);
  await request(app).post('/api/admin/login').set(H).send({ email: EDITOR.email, password: EDITOR.password }).expect(401);

  await admin.put(`/api/admin/users/${row.id}`).set(H).send({ isActive: true }).expect(200);
  const again = await loginAs(app, EDITOR);
  await admin.put(`/api/admin/users/${row.id}`).set(H).send({ role: 'admin' }).expect(200);
  await again.get('/api/admin/me').set(H).expect(401);
  await admin.put(`/api/admin/users/${row.id}`).set(H).send({ role: 'editor' }).expect(200);
});

test('changing your password needs the current one and logs out your other sessions', async () => {
  const app = newApp();
  const user = { email: 'test-password@example.com', password: 'first-password-123', name: 'Password Test', role: 'editor' };
  await addUser(user);
  const laptop = await loginAs(app, user);
  const phone = await loginAs(app, user);

  await laptop.post('/api/admin/me/password').set(H).send({ currentPassword: 'wrong', newPassword: 'second-password-123' }).expect(400);
  await laptop.post('/api/admin/me/password').set(H).send({ currentPassword: user.password, newPassword: 'short' }).expect(400);
  await laptop.post('/api/admin/me/password').set(H).send({ currentPassword: user.password, newPassword: 'second-password-123' }).expect(200);

  await laptop.get('/api/admin/me').set(H).expect(200); // this device got a fresh cookie
  await phone.get('/api/admin/me').set(H).expect(401); // the other one is logged out
  await request(app).post('/api/admin/login').set(H).send({ email: user.email, password: 'second-password-123' }).expect(200);
});

test('an admin can set a new password for someone else', async () => {
  const app = newApp();
  const admin = await loginAs(app, ADMIN);
  const [row] = await q('SELECT id FROM admin_users WHERE email = $1', [NEW_USER]);
  await admin.post(`/api/admin/users/${row.id}/password`).set(H).send({ password: 'short' }).expect(400);
  await admin.post(`/api/admin/users/${row.id}/password`).set(H).send({ password: 'reset-password-123' }).expect(200);
  await request(app).post('/api/admin/login').set(H).send({ email: NEW_USER, password: 'reset-password-123' }).expect(200);
});

test('the public API stays read-only: admin routes are the only way to change content', async () => {
  const app = newApp();
  await request(app).post('/api/pages').send({ slug: 'x' }).expect(405);
  await request(app).delete('/api/pages/facilities').expect(405);
});
