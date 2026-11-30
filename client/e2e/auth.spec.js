// Logging in and out of the admin portal.
import { expect, test } from '@playwright/test';
import { login, users } from './helpers.js';

test.use({ storageState: { cookies: [], origins: [] } });

test('a protected page asks you to log in, then takes you back to it', async ({ page, context }) => {
  await page.goto('/admin/t/site_settings');
  await expect(page).toHaveURL(/\/admin\/login$/);

  await page.getByLabel('Email').fill(users().admin.email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Wrong email or password')).toBeVisible();

  await page.getByLabel('Password').fill(users().admin.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/admin\/t\/site_settings$/);
  await expect(page.getByRole('heading', { name: 'Site settings' })).toBeVisible();

  const cookie = (await context.cookies()).find((c) => c.name === 'hatsoff_admin');
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api/admin' });
  expect(cookie.value.split('.')).toHaveLength(3); // a JSON Web Token
});

test('logging out ends the session, so the old login no longer works', async ({ page }) => {
  await login(page, users().logout);
  await expect(page.getByRole('heading', { name: /Hello, E2E/ })).toBeVisible();
  expect((await page.request.get('/api/admin/me')).status()).toBe(200);

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect((await page.request.get('/api/admin/me')).status()).toBe(401);
});
