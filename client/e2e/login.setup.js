// Logs the test admin in once; the other tests start from this saved login.
import { expect, test as setup } from '@playwright/test';
import { login, users } from './helpers.js';

setup('log in as the test admin', async ({ page }) => {
  await login(page, users().admin);
  await expect(page.getByRole('heading', { name: /Hello, E2E/ })).toBeVisible();
  await page.context().storageState({ path: './test-results/e2e/admin-login.json' });
});
