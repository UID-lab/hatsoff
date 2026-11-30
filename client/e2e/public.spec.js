// The public website, as a visitor sees it.
import { expect, test } from '@playwright/test';
import { api, collectErrors, facilitiesSections, token } from './helpers.js';

test.use({ storageState: { cookies: [], origins: [] } });

test('home and inner pages load without errors, and visitors never download the admin portal', async ({ page }) => {
  const errors = collectErrors(page);
  const adminCode = [];
  page.on('request', (r) => /AdminApp/.test(r.url()) && adminCode.push(r.url()));

  await page.goto('/');
  await expect(page.locator('header').first()).toBeVisible();
  await expect(page.locator('h1').first()).toBeVisible();
  await page.goto('/facilities');
  await expect(page.getByRole('heading', { name: 'TRAINING FACILITIES & INFRASTRUCTURE' })).toBeVisible();
  await page.goto('/no-such-page');
  await expect(page.getByText(/not found/i).first()).toBeVisible();

  expect(adminCode).toEqual([]);
  expect(errors).toEqual([]);
});

test('the Testimonials and Policies menus open over the main menu, and the privacy policy opens from Policies', async ({ page }) => {
  await page.goto('/');
  const quick = page.getByRole('navigation', { name: 'Quick links' });
  // A trial click checks that the link itself would get the click, not the main menu below it.
  await quick.getByRole('button', { name: 'Testimonials' }).hover();
  await quick.getByRole('link', { name: 'Testimonial 1' }).click({ trial: true, timeout: 3000 });
  await quick.getByRole('button', { name: 'Policies' }).hover();
  await quick.getByRole('link', { name: 'CSR Policy' }).click({ trial: true, timeout: 3000 });
  await quick.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page).toHaveURL(/\/privacy-policy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What we collect' })).toBeVisible();

  // The footer lists it with the other policies, and the Sitemap page has it too.
  await expect(page.locator('footer').getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy-policy');
  await page.goto('/sitemap');
  await expect(page.locator('main').getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy-policy');
});

test('formatted text shows bold, italic, links and lists, and unsafe links are not links', async ({ page, request }) => {
  const jwt = await token(request);
  const { sections } = await facilitiesSections(request, jwt);
  const section = sections.find((s) => s.section_type === 'text');
  const body = [
    'Our **simulator** is *Level D* certified. See [flying training](/flying-training), or [this](javascript:alert(1)).',
    '',
    '- First point',
    '- Second **point**',
    '',
    '1. Step one',
    '2. Step two',
  ].join('\n');
  expect((await api(request, jwt, 'PUT', `/tables/page_sections/rows/${section.id}`, { body })).status).toBe(200);

  try {
    await page.goto('/facilities');
    const main = page.locator('main');
    await expect(main.locator('strong', { hasText: 'simulator' })).toBeVisible();
    await expect(main.locator('em', { hasText: 'Level D' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'flying training' })).toHaveAttribute('href', '/flying-training');
    await expect(main.getByText('this', { exact: true })).toBeVisible();
    await expect(main.getByRole('link', { name: 'this', exact: true })).toHaveCount(0);
    await expect(main.locator('ul li', { hasText: 'First point' })).toBeVisible();
    await expect(main.locator('ul li strong', { hasText: 'point' })).toBeVisible();
    await expect(main.locator('ol li', { hasText: 'Step two' })).toBeVisible();
    await expect(main.getByText('javascript:')).toHaveCount(0);
  } finally {
    await api(request, jwt, 'PUT', `/tables/page_sections/rows/${section.id}`, { body: section.body });
  }
});
