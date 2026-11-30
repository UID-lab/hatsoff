// Drag and drop to change the order of rows (sections of a page, menu links …).
import { expect, test } from '@playwright/test';
import { facilitiesSections, toast, token } from './helpers.js';

const publicOrder = async (request) => (await (await request.get('/api/pages/facilities')).json()).sections.map((s) => s.id);

test('dragging a section changes the order on the website, and Undo puts it back', async ({ page, request }) => {
  const { pageId } = await facilitiesSections(request, await token(request));
  const before = await publicOrder(request);

  await page.goto(`/admin/t/page_sections?page_id=${pageId}`);
  await expect(page.getByText('Drag rows by the handle')).toBeVisible();
  const handles = page.getByRole('button', { name: /^Move “/ });
  await expect(handles).toHaveCount(before.length);

  const from = await handles.nth(0).boundingBox();
  const to = await handles.nth(1).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 8, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 12, { steps: 12 });
  await page.mouse.up();

  await expect(toast(page, 'New order saved')).toBeVisible();
  await expect.poll(() => publicOrder(request)).toEqual([before[1], before[0], ...before.slice(2)]);

  await page.locator('[aria-live="polite"]').getByRole('button', { name: 'Undo' }).click();
  await expect(toast(page, 'Order put back')).toBeVisible();
  await expect.poll(() => publicOrder(request)).toEqual(before);
});

test('rows can be moved with the keyboard too (Space, arrow down, Space)', async ({ page, request }) => {
  const { pageId } = await facilitiesSections(request, await token(request));
  const before = await publicOrder(request);
  await page.goto(`/admin/t/page_sections?page_id=${pageId}`);

  // People press keys a moment apart; the drag only listens for arrows once a row is picked up.
  await page.getByRole('button', { name: /^Move “/ }).first().focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
  await expect(toast(page, 'New order saved')).toBeVisible();
  await expect.poll(() => publicOrder(request)).toEqual([before[1], before[0], ...before.slice(2)]);

  await page.locator('[aria-live="polite"]').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => publicOrder(request)).toEqual(before);
});

test('when the list mixes pages, it explains how to reorder instead of offering handles', async ({ page }) => {
  await page.goto('/admin/t/page_sections');
  await expect(page.getByText('To change the order by dragging, show one page at a time')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Move “/ })).toHaveCount(0);
});
