// SITE_ENV=staging: hidden from search engines, flagged to the website.
// Needs a seeded database at DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';

process.env.SITE_ENV = 'staging'; // must be set before the app's config is loaded
const { createApp } = await import('../src/app.js');
const { pool } = await import('../src/db/pool.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const app = createApp({ clientDist: path.join(here, 'fixtures/dist') });
after(() => pool.end());

test('robots.txt blocks everything on staging', async () => {
  const res = await request(app).get('/robots.txt').expect(200);
  assert.equal(res.text, 'User-agent: *\nDisallow: /\n');
});

test('every response carries X-Robots-Tag: noindex', async () => {
  for (const url of ['/', '/facilities', '/api/site', '/media/images/logo.jpg']) {
    const res = await request(app).get(url);
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow', url);
  }
});

test('pages carry a noindex meta tag', async () => {
  const res = await request(app).get('/facilities').expect(200);
  assert.match(res.text, /<meta name="robots" content="noindex, nofollow" \/>/);
});

test('the website is told it is staging (shows the badge)', async () => {
  const res = await request(app).get('/api/site').expect(200);
  assert.equal(res.body.environment, 'staging');
});
