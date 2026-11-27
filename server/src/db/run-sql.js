// Runs a .sql file against DATABASE_URL. Used by `npm run db:schema` / `db:seed`.
// schema.sql and seed.sql DELETE all content, so in production this refuses to run
// unless --force is passed (e.g. `npm run db:setup -- --force` for a first deployment).
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { pool } from './pool.js';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const force = args.includes('--force');

if (!file) {
  console.error('Usage: node src/db/run-sql.js <file.sql> [--force]');
  process.exit(1);
}

if (config.NODE_ENV === 'production' && !force) {
  console.error(
    `✖ Refusing to run ${path.basename(file)} with NODE_ENV=production: it replaces all website content.\n` +
      '  Back up first (pg_dump), then re-run with --force if you really mean it.'
  );
  process.exit(1);
}

const fullPath = path.resolve(process.cwd(), file);
try {
  const sql = await fs.readFile(fullPath, 'utf8');
  await pool.query(sql);
  console.log(`✔ Applied ${path.relative(process.cwd(), fullPath)}`);
} catch (err) {
  console.error(`✖ Failed to apply ${fullPath}:\n  ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
