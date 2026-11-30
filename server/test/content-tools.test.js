// Admin API tools added for editors: reordering, preview, media usage/rename/delete/restore,
// and making existing images web-sized. Needs a migrated, seeded database (npm run db:setup).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { closePools, pool } from '../src/db/pool.js';
import { hashPassword } from '../src/admin/passwords.js';

const H = { 'X-Hatsoff-Admin': '1' };
const ADMIN = { email: 'test-tools-admin@example.com', password: 'tools-admin-password-1', role: 'admin' };
const EDITOR = { email: 'test-tools-editor@example.com', password: 'tools-editor-password-1', role: 'editor' };
const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hatsoff-media-'));
const app = createApp({ mediaDir });
const q = async (sql, params) => (await pool.query(sql, params)).rows;
let admin;
let editor;

async function loginAs(user) {
  const agent = request.agent(app);
  await agent.post('/api/admin/login').set(H).send({ email: user.email, password: user.password }).expect(200);
  return agent;
}
const publicOrder = async (slug) => (await request(app).get(`/api/pages/${slug}`).expect(200)).body.sections.map((s) => s.id);

before(async () => {
  await q(`DELETE FROM admin_users WHERE email LIKE 'test-tools-%@example.com'`);
  for (const u of [ADMIN, EDITOR]) {
    await q('INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)', [u.email, 'Tools Test', u.role, await hashPassword(u.password)]);
  }
  admin = await loginAs(ADMIN);
  editor = await loginAs(EDITOR);
  fs.mkdirSync(path.join(mediaDir, 'images'), { recursive: true });
});

after(async () => {
  await q(`DELETE FROM admin_users WHERE email LIKE 'test-tools-%@example.com'`);
  fs.rmSync(mediaDir, { recursive: true, force: true });
  await closePools();
});

// ---------------------------------------------------------------- reorder

test('reordering a whole group is one save on the website, undone in one step', async () => {
  const [page] = await q(`SELECT id FROM pages WHERE slug = 'facilities'`);
  const before = await publicOrder('facilities');
  const reversed = [...before].reverse();
  const res = await editor.post('/api/admin/tables/page_sections/reorder').set(H).send({ ids: reversed }).expect(200);
  assert.ok(res.body.changed > 0);
  assert.deepEqual(await publicOrder('facilities'), reversed);
  const orders = await q('SELECT sort_order FROM page_sections WHERE page_id = $1 ORDER BY sort_order', [page.id]);
  assert.deepEqual(orders.map((o) => o.sort_order), reversed.map((_, i) => (i + 1) * 10));

  await editor.post(`/api/admin/history/transactions/${res.body.txid}/undo`).set(H).expect(200);
  assert.deepEqual(await publicOrder('facilities'), before);
});

test('reordering refuses mixed groups, incomplete groups and tables without an order', async () => {
  const sections = await q(`SELECT s.id, p.slug FROM page_sections s JOIN pages p ON p.id = s.page_id WHERE p.slug IN ('facilities', 'home') ORDER BY s.id`);
  const facilities = sections.filter((s) => s.slug === 'facilities').map((s) => s.id);
  const home = sections.filter((s) => s.slug === 'home').map((s) => s.id);
  await editor.post('/api/admin/tables/page_sections/reorder').set(H).send({ ids: [facilities[0], home[0]] }).expect(400);
  await editor.post('/api/admin/tables/page_sections/reorder').set(H).send({ ids: facilities.slice(1) }).expect(409);
  await editor.post('/api/admin/tables/page_sections/reorder').set(H).send({ ids: [facilities[0], facilities[0]] }).expect(400);
  await editor.post('/api/admin/tables/pages/reorder').set(H).send({ ids: [1, 2] }).expect(400);
  await editor.post('/api/admin/tables/page_sections/reorder').send({ ids: facilities }).expect(403); // no header
});

// ---------------------------------------------------------------- preview

test('preview returns the page with an unsaved change, and stores and records nothing', async () => {
  const [section] = await q(`SELECT s.id, s.heading FROM page_sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'facilities' AND s.heading IS NOT NULL LIMIT 1`);
  const [{ n: historyBefore }] = await q('SELECT count(*)::int AS n FROM change_history');

  const res = await editor
    .post('/api/admin/preview')
    .set(H)
    .send({ path: '/pages/facilities', table: 'page_sections', id: section.id, values: { heading: 'ONLY IN THE PREVIEW' } })
    .expect(200);
  assert.ok(res.body.sections.some((s) => s.heading === 'ONLY IN THE PREVIEW'));

  const live = await request(app).get('/api/pages/facilities').expect(200);
  assert.ok(live.body.sections.some((s) => s.heading === section.heading));
  const [{ n: historyAfter }] = await q('SELECT count(*)::int AS n FROM change_history');
  assert.equal(historyAfter, historyBefore);
});

test('preview of a new page, of site-wide changes, and of input that would not save', async () => {
  const newPage = await editor
    .post('/api/admin/preview')
    .set(H)
    .send({ path: '/pages/preview-only-page', table: 'pages', id: null, values: { slug: 'preview-only-page', title: 'Preview only' } })
    .expect(200);
  assert.equal(newPage.body.title, 'Preview only');
  await request(app).get('/api/pages/preview-only-page').expect(404);

  const site = await editor
    .post('/api/admin/preview')
    .set(H)
    .send({ path: '/site', table: 'site_settings', id: 'header_cta_label', values: { value: 'Preview button' } })
    .expect(200);
  assert.equal(site.body.settings.header_cta_label, 'Preview button');

  const bad = await editor.post('/api/admin/preview').set(H).send({ path: '/pages/facilities', table: 'pages', id: null, values: { slug: 'Bad Slug' } }).expect(400);
  assert.match(bad.body.error.message, /required|slug/i);
  await editor.post('/api/admin/preview').set(H).send({ path: '/../../etc/passwd' }).expect(400);
  await request(app).post('/api/admin/preview').set(H).send({ path: '/site' }).expect(401);
});

// ---------------------------------------------------------------- media: usage, rename, delete, restore

test("a used file shows where it is used, can't be deleted, and a rename moves its links", async () => {
  await sharp({ create: { width: 64, height: 48, channels: 3, background: '#17506f' } }).jpeg().toFile(path.join(mediaDir, 'images', 'tools-test.jpg'));
  const [page] = await q(`SELECT id, banner_image_url FROM pages WHERE slug = 'facilities'`);
  await editor.put(`/api/admin/tables/pages/rows/${page.id}`).set(H).send({ banner_image_url: '/media/images/tools-test.jpg' }).expect(200);
  try {
    const list = await editor.get('/api/admin/media').set(H).expect(200);
    assert.equal(list.body.find((f) => f.path === '/media/images/tools-test.jpg').uses, 1);
    const usage = await editor.get('/api/admin/media/usage').query({ path: '/media/images/tools-test.jpg' }).set(H).expect(200);
    assert.deepEqual(usage.body.uses.map((u) => [u.table, u.column]), [['pages', 'banner_image_url']]);

    const refused = await editor.delete('/api/admin/media').query({ path: '/media/images/tools-test.jpg' }).set(H).expect(409);
    assert.match(refused.body.error.message, /still used in 1 place/);

    const renamed = await editor.post('/api/admin/media/rename').set(H).send({ path: '/media/images/tools-test.jpg', name: 'Tools Main Photo.JPG' }).expect(200);
    assert.equal(renamed.body.path, '/media/images/tools-main-photo.jpg'); // cleaned, original extension kept
    assert.equal(renamed.body.linksChanged, 1);
    assert.equal((await q('SELECT banner_image_url FROM pages WHERE id = $1', [page.id]))[0].banner_image_url, '/media/images/tools-main-photo.jpg');
    assert.ok(fs.existsSync(path.join(mediaDir, 'images', 'tools-main-photo.jpg')));
    assert.ok(!fs.existsSync(path.join(mediaDir, 'images', 'tools-test.jpg')));
    const [note] = await q(`SELECT note, app_user FROM change_history WHERE table_name = 'pages' ORDER BY id DESC LIMIT 1`);
    assert.match(note.note, /file renamed: \/media\/images\/tools-test\.jpg → \/media\/images\/tools-main-photo\.jpg/);
    assert.equal(note.app_user, EDITOR.email);

    // Undo: back to the exact old name, links follow again.
    await editor.post('/api/admin/media/rename').set(H).send({ path: renamed.body.path, name: renamed.body.previousName, exact: true }).expect(200);
    assert.equal((await q('SELECT banner_image_url FROM pages WHERE id = $1', [page.id]))[0].banner_image_url, '/media/images/tools-test.jpg');
  } finally {
    await editor.put(`/api/admin/tables/pages/rows/${page.id}`).set(H).send({ banner_image_url: page.banner_image_url }).expect(200);
  }
});

test('renaming onto an existing name, or out of the media folders, is refused', async () => {
  await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).png().toFile(path.join(mediaDir, 'images', 'one.png'));
  await sharp({ create: { width: 8, height: 8, channels: 3, background: '#000' } }).png().toFile(path.join(mediaDir, 'images', 'two.png'));
  await editor.post('/api/admin/media/rename').set(H).send({ path: '/media/images/one.png', name: 'two' }).expect(409);
  await editor.post('/api/admin/media/rename').set(H).send({ path: '/media/images/one.png', name: '../../evil.png', exact: true }).expect(400);
  await editor.post('/api/admin/media/rename').set(H).send({ path: '/media/../server/.env', name: 'x' }).expect(400);
  await editor.get('/api/admin/media/usage').query({ path: '/media/.trash/x.png' }).set(H).expect(400);
  await editor.get('/api/admin/media/usage').query({ path: '/media/images/nothing-here.png' }).set(H).expect(404);
});

test('an unused file is deleted to the trash (not served) and can be restored once', async () => {
  const res = await editor.delete('/api/admin/media').query({ path: '/media/images/two.png' }).set(H).expect(200);
  assert.ok(!fs.existsSync(path.join(mediaDir, 'images', 'two.png')));
  await request(app).get('/media/images/two.png').expect(404);
  const trashed = fs.readdirSync(path.join(mediaDir, '.trash'));
  assert.equal(trashed.length, 1);
  // The trash is never served, however the name is written.
  await request(app).get(`/media/.trash/${encodeURIComponent(trashed[0])}`).expect(404);
  await request(app).get(`/media/.trash/${trashed[0]}`).expect(404);

  const restored = await editor.post('/api/admin/media/restore').set(H).send({ trashId: res.body.trashId }).expect(200);
  assert.equal(restored.body.path, '/media/images/two.png');
  await request(app).get('/media/images/two.png').expect(200);
  await editor.post('/api/admin/media/restore').set(H).send({ trashId: res.body.trashId }).expect(404);
  await editor.post('/api/admin/media/restore').set(H).send({ trashId: '../../x' }).expect(400);
});

// ---------------------------------------------------------------- existing images

test('admins make existing images web-sized: report first, then apply (originals kept)', async () => {
  const big = path.join(mediaDir, 'images', 'existing-big.jpg');
  await sharp({ create: { width: 3200, height: 2000, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg({ quality: 92 }).toFile(big);
  const sizeBefore = fs.statSync(big).size;

  await editor.post('/api/admin/media/optimize').set(H).send({}).expect(403); // admins only
  const report = await admin.post('/api/admin/media/optimize').set(H).send({}).expect(200);
  assert.equal(report.body.applied, false);
  const entry = report.body.changed.find((c) => c.path === '/media/images/existing-big.jpg');
  assert.deepEqual([entry.from, entry.to, entry.resized], ['3200×2000', '2000×1250', true]);
  assert.ok(!report.body.changed.some((c) => c.path.endsWith('one.png')), 'small images are left alone');
  assert.equal(fs.statSync(big).size, sizeBefore, 'a report changes nothing');

  const done = await admin.post('/api/admin/media/optimize').set(H).send({ apply: true }).expect(200);
  assert.equal(done.body.applied, true);
  const meta = await sharp(big).metadata();
  assert.deepEqual([meta.width, meta.height], [2000, 1250]);
  assert.ok(fs.statSync(big).size < sizeBefore);
  assert.equal((await sharp(path.join(mediaDir, '.originals', 'images', 'existing-big.jpg')).metadata()).width, 3200, 'original kept');
  await request(app).get('/media/.originals/images/existing-big.jpg').expect(404); // never served

  const again = await admin.post('/api/admin/media/optimize').set(H).send({}).expect(200);
  assert.equal(again.body.changed.length, 0, 'nothing left to do');
});
