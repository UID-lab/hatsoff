import pg from 'pg';
import { config } from '../config.js';

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  max: config.DATABASE_POOL_MAX,
  connectionTimeoutMillis: 5_000, // fail fast (→ 503) instead of hanging when the DB is unreachable
  idleTimeoutMillis: 30_000,
  statement_timeout: 10_000, // no single query may run longer than 10 s
  application_name: 'hatsoff-website',
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL client error', err);
});

// The admin portal writes through its own login (hatsoff_admin on servers), so the
// public website can keep a read-only one. Locally both use DATABASE_URL.
export const adminPool = config.ADMIN_DATABASE_URL
  ? new pg.Pool({
      connectionString: config.ADMIN_DATABASE_URL,
      ssl: config.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
      max: 5,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 15_000,
      application_name: 'hatsoff-admin',
    })
  : pool;
if (adminPool !== pool) adminPool.on('error', (err) => console.error('Unexpected PostgreSQL client error (admin)', err));

export async function closePools() {
  await pool.end();
  if (adminPool !== pool) await adminPool.end();
}

export async function query(text, params) {
  const { rows } = await pool.query(text, params);
  return rows;
}
