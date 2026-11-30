// Migration runner (server/src/db/migrate.js), and migrations that add content to an
// existing database. Needs a database at DATABASE_URL.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DIR, migrate } from '../src/db/migrate.js';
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

test('0004 adds the privacy policy, its links and chat settings once, and keeps a page someone already wrote', async () => {
  const sql = await fs.readFile(path.join(DEFAULT_DIR, '0004_privacy_policy.sql'), 'utf8');
  const client = await pool.connect();
  const counts = async () =>
    (
      await client.query(`
        SELECT (SELECT count(*)::int FROM pages WHERE slug = 'privacy-policy') AS pages,
               (SELECT count(*)::int FROM page_sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'privacy-policy') AS sections,
               (SELECT count(*)::int FROM nav_links WHERE url = '/privacy-policy') AS links,
               (SELECT count(*)::int FROM site_settings WHERE key IN ('chat_privacy_url', 'chat_privacy_label')) AS settings`)
    ).rows[0];
  try {
    // Everything happens in a transaction that is rolled back: the database is left as it was.
    await client.query('BEGIN');
    await client.query(`SET LOCAL hatsoff.skip_history = 'on'`);
    // A database from before 0004.
    await client.query(`DELETE FROM nav_links WHERE url = '/privacy-policy'`);
    await client.query(`DELETE FROM pages WHERE slug = 'privacy-policy'`);
    await client.query(`DELETE FROM site_settings WHERE key IN ('chat_privacy_url', 'chat_privacy_label')`);
    await client.query(sql);
    assert.deepEqual(await counts(), { pages: 1, sections: 9, links: 2, settings: 2 });
    const { rows: links } = await client.query(
      `SELECT n.menu, p.label AS parent, n.open_in_new_tab FROM nav_links n LEFT JOIN nav_links p ON p.id = n.parent_id
        WHERE n.url = '/privacy-policy' ORDER BY n.menu`
    );
    assert.deepEqual(links, [
      { menu: 'sitemap', parent: null, open_in_new_tab: false },
      { menu: 'top', parent: 'Policies', open_in_new_tab: false },
    ]);

    // Again, after the page and a setting were changed: nothing is added or overwritten.
    await client.query(`SET LOCAL hatsoff.skip_history = 'on'`);
    await client.query(`UPDATE page_sections SET body = 'Our own wording' WHERE sort_order = 10 AND page_id = (SELECT id FROM pages WHERE slug = 'privacy-policy')`);
    await client.query(`UPDATE site_settings SET value = '' WHERE key = 'chat_privacy_url'`);
    await client.query(sql);
    assert.deepEqual(await counts(), { pages: 1, sections: 9, links: 2, settings: 2 });
    const { rows } = await client.query(
      `SELECT (SELECT body FROM page_sections WHERE sort_order = 10 AND page_id = (SELECT id FROM pages WHERE slug = 'privacy-policy')) AS body,
              (SELECT value FROM site_settings WHERE key = 'chat_privacy_url') AS url`
    );
    assert.deepEqual(rows[0], { body: 'Our own wording', url: '' });
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
