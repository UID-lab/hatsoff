// "Forgot your password?": email → link → new password → log in.
import { expect, test } from '@playwright/test';
import { lastResetLink, users } from './helpers.js';

test.use({ storageState: { cookies: [], origins: [] } });

test('a forgotten password is reset with the emailed link, which works only once', async ({ page }) => {
  const user = users().forgot;
  const newPassword = 'a-brand-new-password-42';

  await page.goto('/admin/login');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await page.getByLabel('Email').fill(user.email);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

  // Without a mail server the test server prints the email; take the link from its log.
  await expect.poll(lastResetLink, { timeout: 10_000 }).not.toBeNull();
  const link = lastResetLink();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Choose a new password' })).toBeVisible();
  expect(page.url()).not.toContain('token='); // taken out of the address bar

  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByLabel('New password again').fill(newPassword);
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.getByText('Your password has been changed')).toBeVisible();

  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Wrong email or password')).toBeVisible();
  await page.getByLabel('Password').fill(newPassword);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /Hello, E2E/ })).toBeVisible();

  await page.goto(link);
  await page.getByLabel('New password', { exact: true }).fill('yet-another-password-1');
  await page.getByLabel('New password again').fill('yet-another-password-1');
  await page.getByRole('button', { name: 'Save the new password' }).click();
  await expect(page.getByText(/already been used/)).toBeVisible();
});
