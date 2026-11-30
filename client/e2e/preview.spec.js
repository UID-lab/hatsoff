// Seeing an unsaved change on the real page before saving it.
import { expect, test } from '@playwright/test';
import { facilitiesSections, token } from './helpers.js';

test('the preview shows an unsaved change on the real page, and nothing is saved', async ({ page, request }) => {
  const { pageId, sections } = await facilitiesSections(request, await token(request));
  const section = sections.find((s) => s.heading);
  await page.goto(`/admin/t/page_sections?page_id=${pageId}`);
  await page.locator('main li', { hasText: section.heading }).first().getByRole('button', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog').last();
  await editor.getByLabel('Heading', { exact: true }).fill('A HEADING NOT SAVED YET');

  await editor.getByRole('button', { name: 'Preview' }).click();
  const preview = page.getByRole('region', { name: 'Preview of the website' });
  await expect(preview.getByText('Not saved yet')).toBeVisible();
  const frame = page.frameLocator('iframe[title="Preview of the page with your changes"]');
  await expect(frame.getByRole('heading', { name: 'A HEADING NOT SAVED YET' })).toBeVisible();

  // Keeps up with typing.
  await editor.getByLabel('Heading', { exact: true }).fill('A HEADING, STILL NOT SAVED');
  await expect(frame.getByRole('heading', { name: 'A HEADING, STILL NOT SAVED' })).toBeVisible();

  // Screen sizes.
  await preview.getByRole('button', { name: 'Phone' }).click();
  await expect(page.locator('iframe[title="Preview of the page with your changes"]')).toHaveJSProperty('clientWidth', 390);

  // A change that can't be saved can't be previewed either, and says why.
  await editor.getByRole('combobox', { name: /^Page/ }).selectOption('');
  await expect(preview.getByRole('alert')).toContainText("can't be shown yet");

  // Nothing was saved.
  const live = await (await request.get('/api/pages/facilities')).json();
  expect(live.sections.map((s) => s.heading)).toContain(section.heading);

  await preview.getByRole('button', { name: /Close preview|Back to editing/ }).click();
  await expect(preview).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Discard your changes?' }).getByRole('button', { name: 'Discard changes' }).click();
});
