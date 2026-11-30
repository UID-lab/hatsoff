// The admin portal on a phone.
import { expect, test } from '@playwright/test';
import { collectErrors } from './helpers.js';

test('the menu, lists and preview work on a phone, without sideways scrolling', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: /Hello/ })).toBeVisible();

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('dialog', { name: 'Admin menu' }).getByRole('link', { name: 'Menus & links' }).click();
  await expect(page.getByRole('heading', { name: 'Menus & links' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close menu' })).toHaveCount(0);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize().width);

  // The preview covers the editor and has a way back.
  await page.locator('main li').first().getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('region', { name: 'Preview of the website' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to editing' }).click();
  await expect(page.getByRole('region', { name: 'Preview of the website' })).toBeHidden();
  expect(errors).toEqual([]);
});
