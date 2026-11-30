// Website-level behaviour: server-side <head> tags, 404s, robots/sitemap, redirects, limits.
// Needs a seeded database at DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = createApp({ clientDist: path.join(here, 'fixtures/dist') });
after(() => pool.end());

test('page HTML carries the real title, description, canonical and Open Graph tags', async () => {
  const res = await request(app).get('/facilities').expect(200).expect('Content-Type', /html/);
  assert.match(res.text, /<title>Facilities \| [^<]+<\/title>/);
  assert.match(res.text, /<meta name="description" content="A Level D full-mission simulator/);
  assert.match(res.text, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/facilities" \/>/);
  assert.match(res.text, /<meta property="og:image" content="http:\/\/[^"]+\/media\/images\/Innerpage17\.jpg" \/>/);
  assert.doesNotMatch(res.text, /Placeholder/);
  assert.equal((res.text.match(/<title>/g) || []).length, 1);
});

test('home page uses the site name as its title', async () => {
  const res = await request(app).get('/').expect(200);
  assert.match(res.text, /<title>Hatsoff Helicopter Training PVT\.LTD\.<\/title>/);
});

test('unknown pages get a real 404 with noindex (the app still loads)', async () => {
  const res = await request(app).get('/no-such-page').expect(404);
  assert.match(res.text, /<meta name="robots" content="noindex" \/>/);
  assert.match(res.text, /<div id="root"><\/div>/);
  await request(app).get('/Bad_Slug!').expect(404);
});

test('text from the database is HTML-escaped in the head', async () => {
  await pool.query(`UPDATE pages SET subtitle = '<script>x</script> & "q"' WHERE slug = 'sitemap'`);
  try {
    const res = await request(app).get('/sitemap').expect(200);
    assert.match(res.text, /&lt;script&gt;x&lt;\/script&gt; &amp; &quot;q&quot;/);
    assert.doesNotMatch(res.text, /<script>x<\/script>/);
  } finally {
    await pool.query(`UPDATE pages SET subtitle = NULL WHERE slug = 'sitemap'`);
  }
});

test('robots.txt and sitemap.xml', async () => {
  const robots = await request(app).get('/robots.txt').expect(200).expect('Content-Type', /text\/plain/);
  assert.match(robots.text, /Sitemap: http:\/\/[^/]+\/sitemap\.xml/);
  const sitemap = await request(app).get('/sitemap.xml').expect(200).expect('Content-Type', /xml/);
  const locs = sitemap.text.match(/<loc>/g) || [];
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM pages WHERE is_active');
  assert.equal(locs.length, rows[0].n);
  assert.match(sitemap.text, /<loc>http:\/\/[^<]+\/facilities<\/loc>/);
});

test('old .html URLs redirect permanently', async () => {
  await request(app).get('/facilities.html').expect(301).expect('Location', '/facilities');
  await request(app).get('/index.html').expect(301).expect('Location', '/');
});

test('security headers are present', async () => {
  const res = await request(app).get('/').expect(200);
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['referrer-policy'], 'strict-origin-when-cross-origin');
});

test('API responses carry rate-limit headers', async () => {
  const res = await request(app).get('/api/health').expect(200);
  assert.ok(res.headers['ratelimit'] || res.headers['ratelimit-policy'], 'missing RateLimit headers');
});

test('db scripts refuse to wipe content in production without --force', () => {
  let out = '';
  try {
    execFileSync('node', ['src/db/run-sql.js', '../db/seed.sql'], {
      cwd: path.join(here, '..'),
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: 'pipe',
    });
    assert.fail('should have exited with an error');
  } catch (err) {
    out = String(err.stderr);
  }
  assert.match(out, /Refusing to run seed\.sql/);
});

test('admin portal pages are served but never indexed or cached', async () => {
  for (const url of ['/admin', '/admin/login', '/admin/t/pages']) {
    const res = await request(app).get(url).expect(200).expect('Content-Type', /html/);
    assert.match(res.text, /<title>Admin · HATSOFF<\/title>/);
    assert.match(res.text, /<meta name="robots" content="noindex, nofollow" \/>/);
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow');
    assert.equal(res.headers['cache-control'], 'no-store');
  }
});
