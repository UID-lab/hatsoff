// Migration runner (server/src/db/migrate.js). Needs a database at DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const quiet = () => {};
after(async () => {
  await pool.query('DROP TABLE IF EXISTS migration_probe, migration_probe_bad');
  await pool.query(`DELETE FROM schema_migrations WHERE filename IN ('0001_probe.sql', '0001_bad.sql')`);
  await pool.end();
});

test('applies pending migrations once, in order, and records them', async () => {
  const dir = path.join(here, 'fixtures/migrations-ok');
  assert.deepEqual(await migrate(dir, quiet), ['0001_probe.sql']);
  assert.deepEqual(await migrate(dir, quiet), [], 'second run applies nothing');
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM migration_probe');
  assert.equal(rows[0].n, 1);
});

test('a failing migration is rolled back completely and not recorded', async () => {
  const dir = path.join(here, 'fixtures/migrations-bad');
  await assert.rejects(migrate(dir, quiet), /0001_bad\.sql failed and was rolled back/);
  const { rows } = await pool.query(
    `SELECT to_regclass('migration_probe_bad') AS t,
            (SELECT count(*)::int FROM schema_migrations WHERE filename = '0001_bad.sql') AS recorded`
  );
  assert.equal(rows[0].t, null, 'table from the failed file must not exist');
  assert.equal(rows[0].recorded, 0);
});
