// Before the browser tests: a throwaway database and media folder (server/test/e2e-env.js),
// and a server for them on E2E_PORT. Returns the clean-up that runs after the tests.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(here, '../../server');
const outDir = path.resolve(here, '../test-results/e2e');

async function waitForServer(url, server, log) {
  for (let i = 0; i < 150; i++) {
    if (server.exitCode !== null) break;
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`The test server did not start. Its output:\n${fs.readFileSync(log, 'utf8')}`);
}

export default async function globalSetup(config) {
  fs.mkdirSync(outDir, { recursive: true });
  if (!fs.existsSync(path.resolve(here, '../dist/index.html'))) throw new Error('Build the site first: npm run test:e2e does that for you.');

  const env = JSON.parse(execFileSync(process.execPath, ['test/e2e-env.js', 'create', outDir], { cwd: serverDir, encoding: 'utf8' }));
  const baseURL = config.projects[0].use.baseURL;
  const port = new URL(baseURL).port;
  const log = path.join(outDir, 'server.log');
  const out = fs.openSync(log, 'w');
  const server = spawn(process.execPath, ['src/index.js'], {
    cwd: serverDir,
    stdio: ['ignore', out, out],
    env: {
      ...process.env,
      NODE_ENV: 'development', // emails are printed in server.log instead of sent
      SITE_ENV: 'development',
      PORT: port,
      DATABASE_URL: env.databaseUrl,
      ADMIN_DATABASE_URL: '',
      MEDIA_DIR: env.mediaDir,
      SITE_URL: '',
      JWT_SECRET: '',
      SMTP_HOST: '',
      RATE_LIMIT_PER_MINUTE: '0',
      LOGIN_LIMIT_PER_15_MIN: '1000',
      API_DOCS_ENABLED: 'true',
      IMAGE_MAX_PX: '2000',
    },
  });
  await waitForServer(`${baseURL}/api/health`, server, log);

  // For the tests (they run in workers started after this, which inherit process.env).
  process.env.E2E_SERVER_LOG = log;
  process.env.E2E_FIXTURES = env.fixturesDir;
  process.env.E2E_USERS = JSON.stringify(env.users);

  return async () => {
    server.kill();
    await new Promise((r) => (server.exitCode !== null ? r() : server.once('exit', r)));
    execFileSync(process.execPath, ['test/e2e-env.js', 'drop', outDir], { cwd: serverDir, stdio: 'inherit' });
  };
}
