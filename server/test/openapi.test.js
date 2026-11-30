// The Swagger / OpenAPI documentation (/api/docs, /api/openapi.json) matches the real API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import SwaggerParser from '@apidevtools/swagger-parser';
import { createApp } from '../src/app.js';
import { closePools, pool } from '../src/db/pool.js';
import { hashPassword } from '../src/admin/passwords.js';
import { openapi } from '../src/openapi.js';

const H = { 'X-Hatsoff-Admin': '1' };
const USER = { email: 'test-openapi@example.com', password: 'openapi-password-1' };
const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hatsoff-media-'));
const app = createApp({ mediaDir });

before(async () => {
  await pool.query(`DELETE FROM admin_users WHERE email = $1`, [USER.email]);
  await pool.query(`INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, 'OpenAPI Test', 'admin', $2)`, [
    USER.email,
    await hashPassword(USER.password),
  ]);
});

after(async () => {
  await pool.query(`DELETE FROM admin_users WHERE email = $1`, [USER.email]);
  fs.rmSync(mediaDir, { recursive: true, force: true });
  await closePools();
});

test('the OpenAPI document is valid OpenAPI 3.1', async () => {
  await SwaggerParser.validate(structuredClone(openapi));
  assert.equal(openapi.openapi, '3.1.0');
});

test('GET /api/openapi.json serves the document and /api/docs serves Swagger UI', async () => {
  const spec = await request(app).get('/api/openapi.json').expect(200);
  assert.equal(spec.body.openapi, '3.1.0');
  assert.deepEqual(Object.keys(spec.body.paths), Object.keys(openapi.paths));
  const docs = await request(app).get('/api/docs/').expect(200);
  assert.match(docs.text, /swagger-ui/i);
});

// Values used for {placeholders}. Ids that don't exist, so nothing is changed by accident.
const PARAMS = { slug: 'facilities', table: 'news_items', id: '999999999', txid: '999999999' };

test('every documented endpoint exists on the server (and nothing is changed while checking)', async () => {
  const agent = request.agent(app);
  await agent.post('/api/admin/login').set(H).send(USER).expect(200);

  const operations = [];
  for (const [p, item] of Object.entries(openapi.paths)) {
    for (const method of ['get', 'post', 'put', 'delete']) if (item[method]) operations.push([method, p]);
  }
  // Log out last so the other checks run with a session.
  operations.sort(([, a], [, b]) => (a === '/admin/logout') - (b === '/admin/logout'));

  for (const [method, p] of operations) {
    const url = `/api${p.replace(/\{(\w+)\}/g, (_, name) => PARAMS[name])}`;
    const needsQuery = (openapi.paths[p][method].parameters || []).some((q) => q.in === 'query' && q.required);
    const res = await agent[method](url).set(H).send(method === 'get' || method === 'delete' ? undefined : {});
    const message = res.body?.error?.message || '';
    assert.doesNotMatch(message, /No (admin )?API route/, `${method.toUpperCase()} ${url} is documented but missing`);
    assert.ok(res.status < 500, `${method.toUpperCase()} ${url} answered ${res.status}: ${message}`);
    // GETs answer 200, except those that need a query parameter or name a row that doesn't exist.
    if (method === 'get' && !needsQuery && !p.includes('{id}')) assert.equal(res.status, 200, `GET ${url} answered ${res.status}: ${message}`);
  }
  assert.ok(operations.length >= 46);
});
