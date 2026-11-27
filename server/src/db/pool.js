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

export async function query(text, params) {
  const { rows } = await pool.query(text, params);
  return rows;
}
