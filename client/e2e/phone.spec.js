// The admin portal, and the website's chat assistant, on a phone.
import { expect, test } from '@playwright/test';
import { collectErrors } from './helpers.js';

test('the chat fills the screen on a phone, and steps aside to show a page it links to', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  const launcher = page.getByRole('button', { name: 'Chat with the HATSOFF Assistant' });
  await launcher.click();
  const chat = page.getByRole('dialog', { name: 'HATSOFF Assistant' });
  // Full width once it has finished sliding in.
  await expect.poll(async () => Math.round((await chat.boundingBox()).width)).toBe(page.viewportSize().width);

  await chat.getByLabel('Your email address').fill('e2e-phone@example.com');
  await chat.getByLabel('Your email address').press('Enter');
  await chat.getByLabel('Your phone number').fill('9845012345');
  await chat.getByLabel('Your phone number').press('Enter');
  await chat.getByRole('button', { name: 'Facilities', exact: true }).click();
  await chat.getByRole('link', { name: 'Open the Facilities page' }).click();

  await expect(page).toHaveURL(/\/facilities$/);
  await expect(chat).toBeHidden();
  await expect(launcher).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize().width);
  expect(errors).toEqual([]);
});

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
