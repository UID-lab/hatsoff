// Users and roles, and changing your own password.
import { expect, test } from '@playwright/test';
import { login, toast } from './helpers.js';

test('admins add editors; deactivating someone ends their access at once', async ({ page, browser }) => {
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  const add = page.getByRole('dialog', { name: 'Add a user' });
  await add.getByLabel('Name').fill('E2E Editor');
  await add.getByLabel('Email (used to log in)').fill('e2e-editor@example.com');
  await add.getByLabel('Starting password').fill('short');
  await add.getByRole('button', { name: 'Add user' }).click();
  await expect(add.getByText(/at least 12/i).first()).toBeVisible();
  await add.getByLabel('Starting password').fill('editor-password-123');
  await add.getByRole('button', { name: 'Add user' }).click();
  await expect(toast(page, 'Added E2E Editor')).toBeVisible();
  const row = page.locator('main li', { hasText: 'e2e-editor@example.com' });

  const editorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const editor = await editorContext.newPage();
  await login(editor, { email: 'e2e-editor@example.com', password: 'editor-password-123' });
  await expect(editor.getByRole('heading', { name: /Hello, E2E/ })).toBeVisible();
  await expect(editor.getByRole('link', { name: 'Users' })).toHaveCount(0); // editors don't manage users
  await editor.goto('/admin/users');
  await expect(editor).toHaveURL(/\/admin$/);
  expect((await editor.request.get('/api/admin/users')).status()).toBe(403);

  await row.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog', { name: 'Deactivate E2E Editor?' }).getByRole('button', { name: 'Deactivate' }).click();
  await expect(row.getByText('Deactivated')).toBeVisible();
  expect((await editor.request.get('/api/admin/me')).status()).toBe(401); // logged out at once
  await login(editor, { email: 'e2e-editor@example.com', password: 'editor-password-123' });
  await expect(editor.getByText('Wrong email or password')).toBeVisible();

  await row.getByRole('button', { name: 'Reactivate' }).click();
  await expect(toast(page, 'can log in again')).toBeVisible();
  await login(editor, { email: 'e2e-editor@example.com', password: 'editor-password-123' });
  await expect(editor.getByRole('heading', { name: /Hello, E2E/ })).toBeVisible();
  await editorContext.close();
});

test('changing your password checks the current one and the repeat', async ({ page }) => {
  await page.goto('/admin/account');
  await page.getByLabel('Current password').fill('wrong-password-here');
  await page.getByLabel('New password', { exact: true }).fill('a-new-password-123');
  await page.getByLabel('New password again').fill('a-new-password-123');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Your current password is not correct')).toBeVisible();
  await page.getByLabel('New password again').fill('something-else-123');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('The two new passwords are not the same')).toBeVisible();
});
