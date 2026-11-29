// Applies database structure changes in db/migrations/*.sql that have not been applied yet.
//
//   npm run db:migrate
//
// Files run in name order (0001_…, 0002_…), each inside its own transaction, and are
// recorded in the schema_migrations table so they never run twice. A failing file is
// rolled back completely and stops the run. Unlike db:setup, this never deletes content,
// so it is safe — and meant — to run on staging and production at every deploy.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DIR = path.resolve(here, '../../../db/migrations');
const FILE = /^\d{4}_[a-z0-9_-]+\.sql$/i;

export async function pendingMigrations(directory = DEFAULT_DIR) {
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       filename    TEXT PRIMARY KEY,
       applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
     )`
  );
  let files = [];
  try {
    files = (await fs.readdir(directory)).filter((f) => FILE.test(f)).sort();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const { rows } = await pool.query('SELECT filename FROM schema_migrations');
  const applied = new Set(rows.map((r) => r.filename));
  return files.filter((f) => !applied.has(f));
}

export async function migrate(directory = DEFAULT_DIR, log = console.log) {
  const pending = await pendingMigrations(directory);
  if (!pending.length) {
    log('✔ Database structure is up to date (no pending migrations)');
    return [];
  }
  for (const file of pending) {
    const sql = await fs.readFile(path.join(directory, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
      await client.query('COMMIT');
      log(`✔ Applied migration ${file}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw new Error(`Migration ${file} failed and was rolled back (nothing from it was applied): ${err.message}`);
    } finally {
      client.release();
    }
  }
  return pending;
}

// Run from the command line: node src/db/migrate.js [directory]
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ? path.resolve(process.cwd(), process.argv[2]) : DEFAULT_DIR;
  try {
    await migrate(dir);
  } catch (err) {
    console.error(`✖ ${err.message || err.code || err}`);
    if (/permission denied|must be owner/i.test(err.message || '')) {
      console.error('  Migrations must run as the database owner (hatsoff), not hatsoff_web or hatsoff_editor.');
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
