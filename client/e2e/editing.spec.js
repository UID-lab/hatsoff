// Editing content in the admin portal: saving, the image picker, unsaved changes, deleting
// with undo, field messages and the change history.
import { expect, test } from '@playwright/test';
import { api, collectErrors, facilitiesSections, toast, token } from './helpers.js';

test('a saved setting is live on the website, and the history can undo it', async ({ page, browser, request }) => {
  const errors = collectErrors(page);
  await page.goto('/admin/t/site_settings');
  await page.getByPlaceholder('Search site settings…').fill('header_cta_label');
  await page.locator('main li', { hasText: 'header_cta_label' }).getByRole('button', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog', { name: 'header_cta_label' });
  const before = await editor.getByLabel('Value').inputValue();
  await editor.getByLabel('Value').fill('Book Training Today');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(toast(page, "live on the site")).toBeVisible();

  const site = await (await request.get('/api/site')).json();
  expect(site.settings.header_cta_label).toBe('Book Training Today');
  const visitor = await browser.newPage({ viewport: { width: 1600, height: 900 } }); // the header button shows on wide screens
  await visitor.goto('/');
  await expect(visitor.getByRole('link', { name: 'Book Training Today' }).first()).toBeVisible();
  await visitor.close();

  await page.goto('/admin/history?table=site_settings&rowKey=header_cta_label');
  const latest = page.locator('main li').first();
  await expect(latest).toContainText('Book Training Today');
  await expect(latest).toContainText('e2e-admin@example.com');
  await latest.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.getByRole('dialog', { name: 'Undo this change?' }).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await (await request.get('/api/site')).json()).settings.header_cta_label).toBe(before);
  expect(errors).toEqual([]);
});

test('the image picker fills a field, and unsaved changes are never lost by accident', async ({ page }) => {
  await page.goto('/admin/t/pages');
  await page.locator('main li').filter({ has: page.locator('a[href="/facilities"]') }).getByRole('button', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog').last();
  const field = editor.getByLabel('Header photo', { exact: true });
  const original = await field.inputValue();

  await editor.getByRole('button', { name: 'Choose…' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose an image' });
  await picker.locator('ul li button[title="Use e2e-cockpit.jpg"]').click();
  await expect(picker).toBeHidden();
  await expect(field).toHaveValue('/media/images/e2e-cockpit.jpg');

  await page.keyboard.press('Escape');
  const question = page.getByRole('dialog', { name: 'Discard your changes?' });
  await expect(question).toBeVisible();
  await page.keyboard.press('Escape'); // closes only the question
  await expect(question).toBeHidden();
  await expect(field).toBeVisible();
  await page.keyboard.press('Escape');
  await question.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const facilities = await (await page.request.get('/api/pages/facilities')).json();
  expect(facilities.bannerImageUrl).toBe(original);
});

test('deleting a section also deletes its items, and Undo brings them all back', async ({ page, request }) => {
  const jwt = await token(request);
  const { body: items } = await api(request, jwt, 'GET', '/tables/section_items/rows');
  const { body: sections } = await api(request, jwt, 'GET', '/tables/page_sections/rows');
  const count = (id) => items.rows.filter((i) => i.section_id === id).length;
  const victim = sections.rows.find((s) => s.heading && count(s.id) >= 3);

  await page.goto(`/admin/t/page_sections?page_id=${victim.page_id}`);
  await page.locator('main li', { hasText: victim.heading }).first().getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Delete' }).click();
  const question = page.getByRole('dialog', { name: /^Delete/ });
  await expect(question).toContainText('also deletes all items');
  await question.getByRole('button', { name: 'Delete' }).click();
  await expect(toast(page, `Deleted “${victim.heading}”`)).toBeVisible();
  const left = (await api(request, jwt, 'GET', '/tables/section_items/rows')).body.rows.filter((i) => i.section_id === victim.id);
  expect(left).toHaveLength(0);

  await page.locator('[aria-live="polite"]').getByRole('button', { name: 'Undo' }).click();
  await expect(toast(page, `Restored “${victim.heading}”`)).toBeVisible();
  const back = (await api(request, jwt, 'GET', '/tables/section_items/rows')).body.rows.filter((i) => i.section_id === victim.id);
  expect(back).toHaveLength(count(victim.id));

  await page.goto('/admin/history?table=page_sections');
  await expect(page.getByText(/\d+ changes saved together/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Undo all \d+/ }).first()).toBeVisible();
});

test('wrong input is explained next to the field', async ({ page }) => {
  await page.goto('/admin/t/pages');
  await page.getByRole('button', { name: 'Add new' }).click();
  const editor = page.getByRole('dialog').last();
  await editor.getByLabel('Slug (web address)').fill('Bad Slug!');
  await editor.getByRole('button', { name: 'Create' }).click();
  await expect(editor.getByRole('alert').first()).toContainText(/required|slug/i);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Discard your changes?' }).getByRole('button', { name: 'Discard changes' }).click();
});

test('a section edit shows on its page, and View opens that page', async ({ page, request }) => {
  const jwt = await token(request);
  const { pageId, sections } = await facilitiesSections(request, jwt);
  const section = sections.find((s) => s.heading);
  await page.goto(`/admin/t/page_sections?page_id=${pageId}`);
  const row = page.locator('main li', { hasText: section.heading }).first();
  await expect(row.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/facilities');
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('dialog').last().getByLabel('Heading', { exact: true }).fill(`${section.heading} (edited)`);
  await page.getByRole('dialog').last().getByRole('button', { name: 'Save changes' }).click();
  await expect(toast(page, "live on the site")).toBeVisible();
  const visitor = await page.context().browser().newPage();
  await visitor.goto('/facilities');
  await expect(visitor.getByText(`${section.heading} (edited)`).first()).toBeVisible();
  await visitor.close();
  await api(request, jwt, 'PUT', `/tables/page_sections/rows/${section.id}`, { heading: section.heading });
});
