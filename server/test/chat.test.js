// The chat assistant (/api/chat) and the chat enquiries in the admin portal (/api/admin/chat).
// Needs a migrated, seeded database (npm run db:setup). Never sends real email.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closePools, pool } from '../src/db/pool.js';
import { config } from '../src/config.js';
import { outbox } from '../src/mail.js';
import { hashPassword } from '../src/admin/passwords.js';
import { forgetKnowledge } from '../src/chat/knowledge.js';

const H = { 'X-Hatsoff-Admin': '1' };
const ADMIN = { email: 'test-chat-admin@example.com', password: 'chat-admin-password-1', role: 'admin' };
const EDITOR = { email: 'test-chat-editor@example.com', password: 'chat-editor-password-1', role: 'editor' };
const VISITOR = { email: 'chat-test-visitor@example.com', phone: '+91 98450 12345', page: '/facilities' };
// Plenty of room: these tests leave details many times. The limits are tested on their own app.
const app = createApp({ chatLimits: { leadsPerHour: 1000, questionsPer10Minutes: 1000 } });
const q = async (sql, params) => (await pool.query(sql, params)).rows;
let admin;
let editor;
let token;

async function loginAs(user) {
  const agent = request.agent(app);
  await agent.post('/api/admin/login').set(H).send({ email: user.email, password: user.password }).expect(200);
  return agent;
}
const askAs = (t, question, slug) => request(app).post('/api/chat/ask').send({ token: t, question, ...(slug ? { slug } : {}) });
const ask = async (question, slug) => (await askAs(token, question, slug).expect(200)).body;

before(async () => {
  await q(`DELETE FROM chat_leads WHERE email LIKE 'chat-test-%@example.com'`);
  await q(`DELETE FROM admin_users WHERE email LIKE 'test-chat-%@example.com'`);
  for (const u of [ADMIN, EDITOR]) {
    await q('INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)', [u.email, 'Chat Test', u.role, await hashPassword(u.password)]);
  }
  admin = await loginAs(ADMIN);
  editor = await loginAs(EDITOR);
  forgetKnowledge();
  token = (await request(app).post('/api/chat/leads').send(VISITOR).expect(201)).body.token;
});

after(async () => {
  await q(`DELETE FROM chat_leads WHERE email LIKE 'chat-test-%@example.com'`);
  await q(`DELETE FROM admin_users WHERE email LIKE 'test-chat-%@example.com'`);
  await closePools();
});

// ---------------------------------------------------------------- leaving details

test('the chat offers the suggestion buttons from the admin portal, in their order', async () => {
  const { suggestions } = (await request(app).get('/api/chat/suggestions').expect(200)).body;
  const rows = await q(`SELECT label FROM chat_suggestions WHERE is_active ORDER BY sort_order, id`);
  assert.deepEqual(suggestions.map((s) => s.label), rows.map((r) => r.label));
  const accommodation = suggestions.find((s) => s.label === 'Accommodation');
  assert.equal(accommodation.slug, 'accommodation');
  assert.ok(accommodation.question.length > 0);
});

test('details are checked; the same email again keeps one row (new phone number, same visitor)', async () => {
  const bad = await request(app).post('/api/chat/leads').send({ email: 'not-an-email', phone: VISITOR.phone }).expect(400);
  assert.match(bad.body.error.message, /email/i);
  const badPhone = await request(app).post('/api/chat/leads').send({ email: 'chat-test-2@example.com', phone: '12 34' }).expect(400);
  assert.match(badPhone.body.error.message, /phone/i);
  await request(app).post('/api/chat/leads').send({ email: 'chat-test-2@example.com', phone: 'call me maybe' }).expect(400);
  // The hidden field only spam robots fill in.
  await request(app).post('/api/chat/leads').send({ email: 'chat-test-2@example.com', phone: VISITOR.phone, website: 'https://spam.example' }).expect(400);
  assert.equal((await q(`SELECT count(*)::int AS n FROM chat_leads WHERE email = 'chat-test-2@example.com'`))[0].n, 0);

  const again = await request(app).post('/api/chat/leads').send({ email: VISITOR.email.toUpperCase(), phone: '+44 20 7946 0000' }).expect(200);
  assert.ok(again.body.token);
  assert.equal(again.body.expiresInDays, 30);
  const rows = await q(`SELECT phone, source_page FROM chat_leads WHERE email = $1`, [VISITOR.email]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].phone, '+44 20 7946 0000');
  assert.equal(rows[0].source_page, '/facilities');
  await askAs(again.body.token, 'hello').expect(200); // the new token works too
});

test('a new visitor is emailed to CHAT_NOTIFY_EMAIL (when it is set)', async () => {
  const saved = config.CHAT_NOTIFY_EMAIL;
  try {
    config.CHAT_NOTIFY_EMAIL = '';
    const before = outbox.length;
    await request(app).post('/api/chat/leads').send({ email: 'chat-test-quiet@example.com', phone: '9845012345' }).expect(201);
    assert.equal(outbox.length, before);

    config.CHAT_NOTIFY_EMAIL = 'team@example.com';
    await request(app).post('/api/chat/leads').send({ email: 'chat-test-new@example.com', phone: '9845012346', page: '/accommodation' }).expect(201);
    const mail = outbox.at(-1);
    assert.equal(mail.to, 'team@example.com');
    assert.match(mail.subject, /chat-test-new@example\.com/);
    assert.match(mail.text, /9845012346/);
    assert.match(mail.text, /\/accommodation/);
    assert.match(mail.text, /\/admin\/chat/);
    // A returning visitor is not news.
    const count = outbox.length;
    await request(app).post('/api/chat/leads').send({ email: 'chat-test-new@example.com', phone: '9845012346' }).expect(200);
    assert.equal(outbox.length, count);
  } finally {
    config.CHAT_NOTIFY_EMAIL = saved;
  }
});

test('questions need a chat token: an admin token, a forged one or one for a deleted visitor is refused', async () => {
  await request(app).post('/api/chat/ask').send({ question: 'hello' }).expect(400);
  await askAs('nonsense', 'hello').expect(401);
  await askAs(`${token.slice(0, -2)}xx`, 'hello').expect(401);
  const adminToken = (await request(app).post('/api/admin/token').send({ email: ADMIN.email, password: ADMIN.password }).expect(200)).body.access_token;
  await askAs(adminToken, 'hello').expect(401);
  // And the other way round: a chat token doesn't open the admin portal.
  await request(app).get('/api/admin/me').set('Authorization', `Bearer ${token}`).expect(401);

  const gone = (await request(app).post('/api/chat/leads').send({ email: 'chat-test-gone@example.com', phone: '9845012347' }).expect(201)).body.token;
  await q(`DELETE FROM chat_leads WHERE email = 'chat-test-gone@example.com'`);
  await askAs(gone, 'hello').expect(401);
  await askAs(token, 'x'.repeat(501)).expect(400);
});

// ---------------------------------------------------------------- answers

test('"I want to know about the accommodation": the accommodation text, its points and a link to the page', async () => {
  const answer = await ask('I want to know about the accommodation');
  assert.equal(answer.kind, 'page');
  assert.equal(answer.title, 'Accommodation');
  assert.match(answer.text, /4 star/);
  assert.ok(answer.points.includes('Fully Equipped Gymnasium.'));
  assert.deepEqual(answer.links[0], { label: 'Open the Accommodation page', url: '/accommodation' });
  assert.ok(answer.suggestions.length > 0 && !answer.suggestions.some((s) => s.slug === 'accommodation'));
  const [msg] = await q(
    `SELECT m.outcome, m.answer_slug, m.answer_title FROM chat_messages m JOIN chat_leads l ON l.id = m.lead_id
      WHERE l.email = $1 AND m.question = 'I want to know about the accommodation'`,
    [VISITOR.email]
  );
  assert.deepEqual(msg, { outcome: 'page', answer_slug: 'accommodation', answer_title: 'Accommodation' });
});

test("a visitor's own words find the right page; a suggestion button answers from its page", async () => {
  for (const [question, url] of [
    ['Where can I stay during the training?', '/accommodation'],
    ['Do you have a hostel?', '/accommodation'],
    ['Is there a gym?', '/accommodation'],
    ['flying training', '/flying-training'],
    ['Tell me about weapon training', '/weapon-tactical-training'],
    ['Who is on the board of directors?', '/board-of-directors'],
    ['Who owns HATSOFF?', '/promoters'],
  ]) {
    const answer = await ask(question);
    assert.equal(answer.kind, 'page', question);
    assert.equal(answer.links[0].url, url, question);
  }
  const fromButton = await ask('What facilities do you have?', 'facilities');
  assert.equal(fromButton.links[0].url, '/facilities');
  assert.ok(fromButton.points.length > 0);
});

test('overviews, contact details, the address, and questions passed to the team', async () => {
  const courses = await ask('Which training courses do you offer?');
  assert.equal(courses.kind, 'list');
  assert.ok(courses.items.some((i) => i.url === '/flying-training' && i.title === 'Flying Training'));

  const contact = await ask('How can I contact you?');
  assert.equal(contact.kind, 'contact');
  assert.ok(contact.contact.some((c) => c.kind === 'phone'));
  assert.ok(contact.contact.some((c) => c.kind === 'email'));
  assert.equal(contact.links[0].url, '/contact-us');

  const where = await ask('Where are you located?');
  assert.equal(where.kind, 'contact');
  assert.ok(where.contact.length > 0 && where.contact.every((c) => c.kind === 'address'));
  assert.ok(where.links.some((l) => l.url === '/route-map'));

  const price = await ask('How much does the flying training cost?');
  assert.equal(price.kind, 'handoff');
  assert.match(price.text, /chat-test-visitor@example\.com/);
  assert.ok(price.links.some((l) => l.url === '/flying-training')); // the page they named

  const nothing = await ask('xyzzy plugh');
  assert.equal(nothing.kind, 'none');
  assert.match(nothing.text, /chat-test-visitor@example\.com/);
  assert.equal(nothing.links[0].url, '/contact-us');

  assert.equal((await ask('hello')).kind, 'smalltalk');
  assert.equal((await ask('thanks!')).kind, 'smalltalk');

  const outcomes = await q(
    `SELECT m.question, m.outcome FROM chat_messages m JOIN chat_leads l ON l.id = m.lead_id WHERE l.email = $1`,
    [VISITOR.email]
  );
  const outcome = Object.fromEntries(outcomes.map((r) => [r.question, r.outcome]));
  assert.equal(outcome['How much does the flying training cost?'], 'handoff');
  assert.equal(outcome['xyzzy plugh'], 'none');
  assert.equal(outcome['Where are you located?'], 'contact');
});

test('questions about personal data are answered from the privacy policy, and only those', async () => {
  for (const [question, text] of [
    ['What is your privacy policy?', /^This policy explains how HATSOFF/],
    ['What do you do with my phone number?', /^What we collect:/],
    ['Do you use cookies?', /advertising or analytics cookies/],
    ['Is my data safe?', /encrypted connection/],
    ['How long do you keep my information?', /while we deal with your enquiry/],
    ['Please delete my data', /correct or delete it/],
  ]) {
    const answer = await ask(question);
    assert.equal(answer.kind, 'page', question);
    assert.match(answer.text, text, question);
    assert.deepEqual(answer.links, [{ label: 'Open the Privacy Policy page', url: '/privacy-policy' }], question);
  }
  // Its text mentions phone numbers, email, the route map…: other questions never get it.
  for (const question of ['What is your phone number?', 'How can I contact you?', 'Where are you located?', 'Is there a gym?', 'Do you offer private pilot training?']) {
    const answer = await ask(question);
    const urls = [...(answer.links || []), ...(answer.items || [])].map((l) => l.url);
    assert.ok(!urls.includes('/privacy-policy'), question);
    assert.ok(!answer.suggestions.some((s) => s.slug === 'privacy-policy'), question);
  }
  assert.equal((await ask('What is your phone number?')).kind, 'contact');
});

test('the assistant follows the content: edits, hidden pages and switching the chat off', async () => {
  // An edit in the admin portal is answered (after KNOWLEDGE_SECONDS; here straight away).
  const [section] = await q(
    `SELECT s.id, s.body FROM page_sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'accommodation' AND s.section_type = 'list'`
  );
  const edit = await admin
    .put(`/api/admin/tables/page_sections/rows/${section.id}`)
    .set(H)
    .send({ body: 'Pilots stay in the HATSOFF Air Crew Residency, a short walk from the simulators.' })
    .expect(200);
  forgetKnowledge();
  assert.match((await ask('Where can I stay?')).text, /short walk from the simulators/);
  const [change] = await q(`SELECT txid FROM change_history WHERE table_name = 'page_sections' AND row_key = $1 ORDER BY id DESC LIMIT 1`, [
    String(edit.body.id),
  ]);
  await admin.post(`/api/admin/history/transactions/${change.txid}/undo`).set(H).expect(200);

  // A hidden page is never used for an answer.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL hatsoff.skip_history = 'on'`);
    await client.query(`UPDATE pages SET is_active = false WHERE slug = 'accommodation'`);
    await client.query('COMMIT');
    forgetKnowledge();
    const answer = await ask('I want to know about the accommodation');
    assert.ok(!(answer.links || []).some((l) => l.url === '/accommodation'));
  } finally {
    await client.query(`BEGIN; SET LOCAL hatsoff.skip_history = 'on'; UPDATE pages SET is_active = true WHERE slug = 'accommodation'; COMMIT;`);
    client.release();
  }

  // Switched off under Site settings: no chat at all.
  await q(`UPDATE site_settings SET value = 'false' WHERE key = 'chat_enabled'`);
  forgetKnowledge();
  try {
    await request(app).get('/api/chat/suggestions').expect(404);
    await request(app).post('/api/chat/leads').send({ email: 'chat-test-off@example.com', phone: '9845012348' }).expect(404);
    await askAs(token, 'hello').expect(404);
  } finally {
    await q(`UPDATE site_settings SET value = 'true' WHERE key = 'chat_enabled'`);
    forgetKnowledge();
  }
});

test('saving details is limited to 10 tries an hour per IP address', async () => {
  const fresh = createApp();
  for (let i = 0; i < 10; i += 1) await request(fresh).post('/api/chat/leads').send({ email: 'bad', phone: '1' }).expect(400);
  await request(fresh).post('/api/chat/leads').send({ email: 'chat-test-limit@example.com', phone: '9845012349' }).expect(429);
});

// ---------------------------------------------------------------- admin portal

test('the portal lists the enquiries and their questions; status and notes can be changed', async () => {
  await request(app).get('/api/admin/chat/leads').expect(401);
  const list = (await editor.get('/api/admin/chat/leads?q=chat-test-visitor').expect(200)).body;
  const lead = list.leads.find((l) => l.email === VISITOR.email);
  assert.ok(lead);
  assert.ok(lead.questions >= 10);
  assert.ok(lead.forTeam >= 2); // the price question and the one nothing matched
  assert.equal(typeof list.counts.new, 'number');

  const detail = (await editor.get(`/api/admin/chat/leads/${lead.id}`).expect(200)).body;
  assert.equal(detail.messages[0].question, 'hello'); // oldest first
  assert.ok(detail.messages.some((m) => m.outcome === 'page' && m.answerSlug === 'accommodation'));

  await editor.put(`/api/admin/chat/leads/${lead.id}`).send({ status: 'contacted' }).expect(403); // no X-Hatsoff-Admin header
  await editor.put(`/api/admin/chat/leads/${lead.id}`).set(H).send({ status: 'archived' }).expect(400);
  const changed = (await editor.put(`/api/admin/chat/leads/${lead.id}`).set(H).send({ status: 'contacted', notes: '=Called, sending the brochure' }).expect(200)).body;
  assert.equal(changed.status, 'contacted');
  assert.equal(changed.notes, '=Called, sending the brochure');
  const contacted = (await editor.get('/api/admin/chat/leads?status=contacted').expect(200)).body;
  assert.ok(contacted.leads.some((l) => l.id === lead.id));
  assert.ok(!(await editor.get('/api/admin/chat/leads?status=new').expect(200)).body.leads.some((l) => l.id === lead.id));

  // The spreadsheet: one row per visitor; text that looks like a formula is made harmless.
  const csv = await editor.get('/api/admin/chat/export?q=chat-test-visitor').expect(200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.headers['content-disposition'], /attachment; filename="hatsoff-chat-enquiries-\d{4}-\d{2}-\d{2}\.csv"/);
  assert.match(csv.text, /^﻿Email,Phone,Status,Notes/);
  assert.match(csv.text, /chat-test-visitor@example\.com,'\+44 20 7946 0000,contacted,"'=Called, sending the brochure"/);
  assert.match(csv.text, /I want to know about the accommodation/);

  const summary = (await editor.get('/api/admin/summary').expect(200)).body;
  assert.equal(typeof summary.chat.new, 'number');
  assert.ok(summary.chat.total >= 1);
  assert.equal(summary.counts.chat_suggestions, (await q('SELECT count(*)::int AS n FROM chat_suggestions'))[0].n);
});

test('the portal shows 50 enquiries at a time, and the next ones on request', async () => {
  await q(
    `INSERT INTO chat_leads (email, phone, last_seen_at)
     SELECT 'chat-test-page-' || n || '@example.com', '98450' || lpad(n::text, 5, '0'), now() - n * interval '1 minute'
       FROM generate_series(1, 51) AS n`
  );
  const first = (await editor.get('/api/admin/chat/leads?q=chat-test-page-').expect(200)).body;
  assert.equal(first.leads.length, 50);
  assert.equal(first.hasMore, true);
  assert.equal(first.leads[0].email, 'chat-test-page-1@example.com'); // most recent first
  const second = (await editor.get('/api/admin/chat/leads?q=chat-test-page-&page=2').expect(200)).body;
  assert.deepEqual(second.leads.map((l) => l.email), ['chat-test-page-51@example.com']);
  assert.equal(second.hasMore, false);
  await q(`DELETE FROM chat_leads WHERE email LIKE 'chat-test-page-%@example.com'`);
});

test('only admins delete an enquiry, and then its questions are gone for good', async () => {
  const [lead] = await q(`SELECT id FROM chat_leads WHERE email = $1`, [VISITOR.email]);
  await editor.delete(`/api/admin/chat/leads/${lead.id}`).set(H).expect(403);
  await admin.delete(`/api/admin/chat/leads/${lead.id}`).set(H).expect(200);
  await admin.get(`/api/admin/chat/leads/${lead.id}`).expect(404);
  assert.equal((await q('SELECT count(*)::int AS n FROM chat_messages WHERE lead_id = $1', [lead.id]))[0].n, 0);
  // Not in the change history either (it would keep a copy of their details).
  assert.equal((await q(`SELECT count(*)::int AS n FROM change_history WHERE table_name IN ('chat_leads', 'chat_messages')`))[0].n, 0);
  await askAs(token, 'hello').expect(401);
});

test('chat suggestions are content: edited in the portal, recorded in the history, answered at once', async () => {
  const created = (await admin.post('/api/admin/tables/chat_suggestions/rows').set(H).send({ label: 'Photos', question: 'Can I see photos?', sort_order: 5 }).expect(201)).body;
  forgetKnowledge();
  const { suggestions } = (await request(app).get('/api/chat/suggestions').expect(200)).body;
  assert.equal(suggestions[0].label, 'Photos');
  const [change] = await q(`SELECT txid FROM change_history WHERE table_name = 'chat_suggestions' AND row_key = $1 ORDER BY id DESC LIMIT 1`, [
    String(created.id),
  ]);
  await admin.post(`/api/admin/history/transactions/${change.txid}/undo`).set(H).expect(200);
  await admin.post('/api/admin/tables/chat_suggestions/rows').set(H).send({ label: '', question: 'x' }).expect(400);
  forgetKnowledge();
  assert.notEqual((await request(app).get('/api/chat/suggestions').expect(200)).body.suggestions[0].label, 'Photos');
});
