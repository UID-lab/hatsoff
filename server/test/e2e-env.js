// The throwaway environment the browser tests (client/e2e) run against. Never touches the
// real content or media:
//
//   node test/e2e-env.js create <outDir>   → a fresh database "<your database>_e2e" (structure,
//                                             migrations, original content, test users), a
//                                             temporary media folder and test files; prints JSON
//   node test/e2e-env.js drop <outDir>     → removes the database and the media folder
//
// Run from server/ (it reads server/.env). Creating a database needs the CREATEDB right, which
// the Docker database user has. Otherwise: ALTER ROLE <user> CREATEDB, or set E2E_DATABASE_URL
// to an empty database of your own.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import sharp from 'sharp';
import { config } from '../src/config.js';
import { hashPassword } from '../src/admin/passwords.js';

const [command, outDir] = process.argv.slice(2);
if (!['create', 'drop'].includes(command) || !outDir) {
  console.error('Usage: node test/e2e-env.js create|drop <outDir>');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const stateFile = path.join(outDir, 'env.json');

const main = new URL(config.DATABASE_URL);
const own = Boolean(process.env.E2E_DATABASE_URL);
const target = new URL(process.env.E2E_DATABASE_URL || config.DATABASE_URL);
if (!own) target.pathname = `/${decodeURIComponent(main.pathname.slice(1))}_e2e`;
const dbName = decodeURIComponent(target.pathname.slice(1));
if (!own && dbName === decodeURIComponent(main.pathname.slice(1))) throw new Error('Refusing to use the main database for tests');
const ssl = config.DATABASE_SSL ? { rejectUnauthorized: false } : undefined;
const quote = (name) => `"${name.replace(/"/g, '""')}"`;

async function onMain(sql) {
  const client = new pg.Client({ connectionString: main.toString(), ssl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

function run(args) {
  const res = spawnSync(process.execPath, args, {
    cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
    env: { ...process.env, DATABASE_URL: target.toString(), NODE_ENV: 'development' },
    encoding: 'utf8',
  });
  if (res.status !== 0) throw new Error(`${args.join(' ')} failed:\n${res.stdout}\n${res.stderr}`);
}

export const USERS = {
  admin: { email: 'e2e-admin@example.com', password: 'e2e-admin-password-1', name: 'E2E Admin', role: 'admin' },
  logout: { email: 'e2e-logout@example.com', password: 'e2e-logout-password-1', name: 'E2E Logout', role: 'editor' },
  forgot: { email: 'e2e-forgot@example.com', password: 'e2e-forgot-password-1', name: 'E2E Forgot', role: 'editor' },
};

async function create() {
  if (own) {
    // Use the given database, emptied first.
    const client = new pg.Client({ connectionString: target.toString(), ssl });
    await client.connect();
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await client.end();
  } else {
    try {
      await onMain(`DROP DATABASE IF EXISTS ${quote(dbName)} WITH (FORCE)`);
      await onMain(`CREATE DATABASE ${quote(dbName)}`);
    } catch (err) {
      throw new Error(
        `Could not create the test database "${dbName}": ${err.message}\n` +
          `Give your database user that right (as a superuser: ALTER ROLE ${main.username} CREATEDB),\n` +
          'or set E2E_DATABASE_URL to an empty database the tests may use.'
      );
    }
  }
  run(['src/db/run-sql.js', '../db/schema.sql']);
  run(['src/db/migrate.js']);
  run(['src/db/run-sql.js', '../db/seed.sql']);

  const client = new pg.Client({ connectionString: target.toString(), ssl });
  await client.connect();
  for (const u of Object.values(USERS)) {
    await client.query('INSERT INTO admin_users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)', [u.email, u.name, u.role, await hashPassword(u.password)]);
  }
  await client.end();

  // A small media library: a few images (one oversized), a PDF; plus files to upload.
  const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hatsoff-e2e-media-'));
  const fixturesDir = path.join(outDir, 'fixtures');
  for (const dir of ['images', 'pdf', 'video']) fs.mkdirSync(path.join(mediaDir, dir), { recursive: true });
  fs.mkdirSync(fixturesDir, { recursive: true });
  const photo = (width, height, colour) => sharp({ create: { width, height, channels: 3, background: colour } });
  const noisy = (width, height) => sharp({ create: { width, height, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } });
  await photo(800, 600, '#17506f').jpeg().toFile(path.join(mediaDir, 'images', 'e2e-hangar.jpg'));
  await photo(800, 600, '#b3cb15').jpeg().toFile(path.join(mediaDir, 'images', 'e2e-cockpit.jpg'));
  await photo(600, 400, '#b675a7').png().toFile(path.join(mediaDir, 'images', 'e2e-badge.png'));
  await noisy(3200, 2000).jpeg({ quality: 92 }).toFile(path.join(mediaDir, 'images', 'e2e-oversized.jpg'));
  fs.writeFileSync(path.join(mediaDir, 'pdf', 'e2e-brochure.pdf'), '%PDF-1.4\n% e2e test file\n');
  await noisy(4000, 3000).jpeg({ quality: 92 }).toFile(path.join(fixturesDir, 'big-photo.jpg'));
  await photo(320, 200, '#2c6d8f').png().toFile(path.join(fixturesDir, 'small.png'));

  const env = { databaseUrl: target.toString(), databaseName: dbName, dropDatabase: !own, mediaDir, fixturesDir, users: USERS };
  fs.writeFileSync(stateFile, JSON.stringify(env, null, 2));
  console.log(JSON.stringify(env));
}

async function drop() {
  const env = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;
  if (env?.mediaDir && env.mediaDir.startsWith(path.join(os.tmpdir(), 'hatsoff-e2e-media-'))) fs.rmSync(env.mediaDir, { recursive: true, force: true });
  if (env?.dropDatabase) await onMain(`DROP DATABASE IF EXISTS ${quote(env.databaseName)} WITH (FORCE)`);
  fs.rmSync(stateFile, { force: true });
}

await (command === 'create' ? create() : drop());
