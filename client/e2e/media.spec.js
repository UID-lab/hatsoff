// The media library: uploads, resizing, renaming (links follow), deleting (only when unused).
import { expect, test } from '@playwright/test';
import { api, fixture, toast, token } from './helpers.js';

const card = (page, name) => page.locator('main li').filter({ has: page.getByText(name, { exact: true }) });

test('uploads: real images are accepted, fakes refused, big photos made web-sized', async ({ page }) => {
  await page.goto('/admin/media');
  const input = page.locator('input[type=file]');
  await input.setInputFiles(fixture('small.png'));
  await expect(toast(page, 'Uploaded small.png')).toBeVisible();
  await input.setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') });
  await expect(toast(page, 'fake.png:')).toContainText('not a real');
  await input.setInputFiles({ name: 'x.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
  await expect(toast(page, 'x.svg:')).toBeVisible();
  await input.setInputFiles(fixture('big-photo.jpg'));
  await expect(toast(page, 'Uploaded big-photo.jpg')).toContainText('resized from 4000×3000 to 2000×1500');
});

test('a file in use cannot be deleted, and renaming it changes the links too (with Undo)', async ({ page, request }) => {
  const jwt = await token(request);
  const pages = (await api(request, jwt, 'GET', '/tables/pages/rows')).body.rows;
  const facilities = pages.find((p) => p.slug === 'facilities');
  await api(request, jwt, 'PUT', `/tables/pages/rows/${facilities.id}`, { banner_image_url: '/media/images/e2e-hangar.jpg' });

  try {
    await page.goto('/admin/media');
    await expect(card(page, 'e2e-hangar.jpg').getByText('Used ×1')).toBeVisible();

    await page.getByRole('button', { name: 'Delete e2e-hangar.jpg' }).click();
    const blocked = page.getByRole('dialog', { name: 'e2e-hangar.jpg is still in use' });
    await expect(blocked).toContainText('Pages › Facilities');
    await blocked.getByRole('button', { name: 'OK' }).click();

    await page.getByRole('button', { name: 'Rename e2e-hangar.jpg' }).click();
    const rename = page.getByRole('dialog', { name: 'Rename e2e-hangar.jpg' });
    await rename.getByLabel('New name').fill('Hangar Main');
    await rename.getByRole('button', { name: 'Rename' }).click();
    await expect(toast(page, 'Renamed to hangar-main.jpg')).toContainText('1 link on the site changed with it');
    await expect.poll(async () => (await (await request.get('/api/pages/facilities')).json()).bannerImageUrl).toBe('/media/images/hangar-main.jpg');
    expect((await request.get('/media/images/hangar-main.jpg')).status()).toBe(200);

    await page.locator('[aria-live="polite"]').getByRole('button', { name: 'Undo' }).first().click();
    await expect(toast(page, 'Renamed back to e2e-hangar.jpg')).toBeVisible();
    await expect.poll(async () => (await (await request.get('/api/pages/facilities')).json()).bannerImageUrl).toBe('/media/images/e2e-hangar.jpg');
  } finally {
    await api(request, jwt, 'PUT', `/tables/pages/rows/${facilities.id}`, { banner_image_url: facilities.banner_image_url });
  }
});

test('an unused file can be deleted and restored', async ({ page, request }) => {
  await page.goto('/admin/media');
  await expect(card(page, 'e2e-badge.png').getByText('Not used')).toBeVisible();
  await page.getByRole('button', { name: 'Delete e2e-badge.png' }).click();
  await page.getByRole('dialog', { name: 'Delete e2e-badge.png?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(toast(page, 'Deleted e2e-badge.png')).toBeVisible();
  await expect(card(page, 'e2e-badge.png')).toHaveCount(0);
  expect((await request.get('/media/images/e2e-badge.png')).status()).toBe(404);

  await page.locator('[aria-live="polite"]').getByRole('button', { name: 'Undo' }).first().click();
  await expect(toast(page, 'Restored e2e-badge.png')).toBeVisible();
  await expect(card(page, 'e2e-badge.png')).toHaveCount(1);
  expect((await request.get('/media/images/e2e-badge.png')).status()).toBe(200);
});

test('admins can make the images already in the library web-sized', async ({ page }) => {
  await page.goto('/admin/media');
  await page.getByRole('button', { name: 'Check images' }).click();
  const report = page.getByRole('dialog', { name: /can be made web-sized/ });
  await expect(report).toContainText('e2e-oversized.jpg');
  await expect(report).toContainText('3200×2000 → 2000×1250');
  await report.getByRole('button', { name: 'Make them web-sized' }).click();
  await expect(toast(page, /Made \d+ images? web-sized/)).toBeVisible();

  await page.getByRole('button', { name: 'Check images' }).click();
  await expect(page.getByRole('dialog', { name: 'All images are already web-sized' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).last().click();
});
