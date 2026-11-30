// Browser tests of the website and the admin portal (client/e2e). Run them with
//   npm run test:e2e        (from the project root; builds the site first)
// The first time, install the browser:  npm run test:setup
//
// They never touch your content or media: e2e/global-setup.js creates a throwaway database
// ("<your database>_e2e") and media folder, starts the server on E2E_PORT (4400) for them,
// and removes everything afterwards. Screenshots of failures: client/test-results/e2e.
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4400);
// A browser that is already installed elsewhere (e.g. a CI image) can be used instead.
const launchOptions = process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results/e2e/output',
  // One server and one database for all tests: they run one after another.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: './test-results/e2e/report' }]],
  globalSetup: './e2e/global-setup.js',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off', // npx playwright test --trace on, to debug a failure
    screenshot: 'only-on-failure',
    launchOptions,
  },
  projects: [
    { name: 'login', testMatch: /login\.setup\.js/, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'desktop',
      testIgnore: /phone\.spec\.js/,
      dependencies: ['login'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, storageState: './test-results/e2e/admin-login.json' },
    },
    {
      name: 'phone',
      testMatch: /phone\.spec\.js/,
      dependencies: ['login'],
      use: { ...devices['Pixel 7'], storageState: './test-results/e2e/admin-login.json' },
    },
  ],
});
