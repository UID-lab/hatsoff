// Integration tests: need a seeded database at DATABASE_URL (npm run db:setup).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';

const app = createApp();
after(() => pool.end());

test('GET /api/health reports database ok', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.equal(res.body.database, 'ok');
});

test('GET /api/site returns settings, menus and contact details', async () => {
  const res = await request(app).get('/api/site').expect(200);
  assert.ok(res.body.settings.logo_url);
  assert.ok(res.body.navigation.main.length > 0);
  assert.ok(res.body.navigation.top.find((l) => l.label === 'Testimonials').children.length === 2);
  assert.ok(res.body.contact.some((c) => c.kind === 'email'));
  assert.equal(res.body.environment, 'development');
});

test('GET /api/home returns banner and four highlights', async () => {
  const res = await request(app).get('/api/home').expect(200);
  assert.ok(res.body.bannerImageUrl);
  assert.equal(res.body.highlights.length, 4);
});

test('GET /api/pages/:slug returns sections with items, hiding inactive rows', async () => {
  const res = await request(app).get('/api/pages/board-of-directors').expect(200);
  const table = res.body.sections.find((s) => s.type === 'table');
  assert.equal(table.items.length, 4); // the inactive (commented-out) director is excluded
});

test('the privacy policy is a page, under Policies (same tab), on the sitemap and linked from the chat', async () => {
  const page = (await request(app).get('/api/pages/privacy-policy').expect(200)).body;
  assert.equal(page.title, 'Privacy Policy');
  assert.ok(page.sections.some((s) => s.heading === 'What we collect'));
  const site = (await request(app).get('/api/site').expect(200)).body;
  const policies = site.navigation.top.find((l) => l.label === 'Policies').children;
  assert.deepEqual(
    policies.filter((l) => l.url === '/privacy-policy').map((l) => [l.label, l.openInNewTab]),
    [['Privacy Policy', false]]
  );
  assert.ok(site.navigation.sitemap.some((l) => l.url === '/privacy-policy'));
  assert.equal(site.settings.chat_privacy_url, '/privacy-policy');
  assert.equal(site.settings.chat_privacy_label, 'Read our privacy policy');
});

test('invalid slug -> 400 with details', async () => {
  const res = await request(app).get('/api/pages/Bad_Slug!').expect(400);
  assert.equal(res.body.error.status, 400);
  assert.ok(Array.isArray(res.body.error.details));
});

test('unknown page -> 404', async () => {
  await request(app).get('/api/pages/does-not-exist').expect(404);
});

test('unknown API route -> 404 JSON, write methods -> 405', async () => {
  await request(app).get('/api/nope').expect(404).expect('Content-Type', /json/);
  await request(app).post('/api/pages/home').expect(405);
});

test('media files are served', async () => {
  await request(app).get('/media/images/logo.jpg').expect(200).expect('Content-Type', /image/);
});
