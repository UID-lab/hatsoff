// The formatting toolbar for text: bold, italic, links and lists.
import { expect, test } from '@playwright/test';
import { facilitiesSections, token } from './helpers.js';

test('the toolbar and shortcuts format text, and the preview shows it formatted', async ({ page, request }) => {
  const { pageId, sections } = await facilitiesSections(request, await token(request));
  const section = sections.find((s) => s.section_type === 'text');
  await page.goto(`/admin/t/page_sections?page_id=${pageId}`);
  // A text block without a heading is listed under its type, "text".
  await page.getByRole('button', { name: /^text Column: main/ }).first().click();
  const editor = page.getByRole('dialog').last();
  const toolbar = editor.getByRole('toolbar', { name: 'Formatting' });
  const text = editor.getByLabel('Text', { exact: true });
  // Select like a person would: after the previous button has finished (it restores the selection next frame).
  const select = (start, end) =>
    text.evaluate(
      async (el, [s, e]) => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        el.setSelectionRange(s, e);
      },
      [start, end]
    );

  await text.fill('Hello world');
  await select(6, 11);
  await toolbar.getByRole('button', { name: /^Bold/ }).click();
  await expect(text).toHaveValue('Hello **world**');
  await toolbar.getByRole('button', { name: /^Bold/ }).click(); // again: removes it
  await expect(text).toHaveValue('Hello world');
  await toolbar.getByRole('button', { name: /^Bold/ }).click();

  await select(0, 5);
  await text.press('ControlOrMeta+i');
  await expect(text).toHaveValue('*Hello* **world**');

  await select(17, 17);
  await toolbar.getByRole('button', { name: /^Link/ }).click();
  await editor.getByLabel('Link to').fill('javascript:alert(1)');
  await editor.getByRole('button', { name: 'Insert link' }).click();
  await expect(editor.getByRole('alert').first()).toContainText('Use a page of this site');
  await editor.getByLabel('Link to').fill('/contact-us');
  await editor.getByLabel('Link to').press('Enter');
  await expect(text).toHaveValue('*Hello* **world**[link text](/contact-us)');

  await select(0, 0); // let the link button finish first (it selects the link text next frame)
  await text.fill('Intro\nOne\nTwo');
  await select(6, 13);
  await toolbar.getByRole('button', { name: 'Bulleted list' }).click();
  await expect(text).toHaveValue('Intro\n- One\n- Two');
  await toolbar.getByRole('button', { name: 'Numbered list' }).click();
  await expect(text).toHaveValue('Intro\n1. One\n2. Two');

  await select(0, 0);
  await text.fill('*Hello* **world** ***both***, see [contact](/contact-us).\n\n- One\n- Two');
  await editor.getByRole('button', { name: 'Preview' }).click();
  const frame = page.frameLocator('iframe[title="Preview of the page with your changes"]');
  await expect(frame.locator('main em', { hasText: 'Hello' })).toBeVisible();
  await expect(frame.locator('main strong', { hasText: 'world' })).toBeVisible();
  await expect(frame.locator('main strong em', { hasText: 'both' })).toBeVisible();
  await expect(frame.locator('main').getByRole('link', { name: 'contact' })).toHaveAttribute('href', '/contact-us');
  await expect(frame.locator('main ul li', { hasText: 'Two' })).toBeVisible();

  // Nothing saved.
  const live = await (await request.get('/api/pages/facilities')).json();
  expect(live.sections.find((s) => s.id === section.id).body).toBe(section.body);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', { name: 'Discard your changes?' }).getByRole('button', { name: 'Discard changes' }).click();
});

test('blocks that show one paragraph offer bold, italic and links but no lists', async ({ page, request }) => {
  const { body } = await request
    .fetch('/api/admin/tables/page_sections/rows', { headers: { Authorization: `Bearer ${await token(request)}` } })
    .then(async (r) => ({ body: await r.json() }));
  const hero = body.rows.find((s) => s.section_type === 'hero');
  await page.goto(`/admin/t/page_sections?page_id=${hero.page_id}`);
  await page.locator('main li').filter({ hasText: 'Block type: hero' }).first().getByRole('button', { name: 'Edit' }).click();
  const toolbar = page.getByRole('dialog').last().getByRole('toolbar', { name: 'Formatting' });
  await expect(toolbar.getByRole('button', { name: /^Bold/ })).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Bulleted list' })).toHaveCount(0);
  await page.keyboard.press('Escape');
});
