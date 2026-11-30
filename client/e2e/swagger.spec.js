// The API documentation (Swagger UI at /api/docs), used with a Bearer token.
import { expect, test } from '@playwright/test';
import { users } from './helpers.js';

test.use({ storageState: { cookies: [], origins: [] } });

test('Swagger UI gets a token and calls an admin endpoint with it', async ({ page }) => {
  await page.goto('/api/docs/');
  await expect(page.locator('.swagger-ui .info .title')).toContainText('HATSOFF');
  const tags = page.locator('.opblock-tag');
  for (let i = 0; i < (await tags.count()); i++) await tags.nth(i).click();
  const op = (method, path) =>
    page.locator(`.opblock-${method}`).filter({ has: page.locator('.opblock-summary-path', { hasText: new RegExp(`^${path.replace(/[/{}]/g, '\\$&')}$`) }) });

  const tokenOp = op('post', '/admin/token');
  await tokenOp.locator('.opblock-summary').click();
  await tokenOp.getByRole('button', { name: 'Try it out' }).click();
  await tokenOp.locator('textarea.body-param__text').fill(JSON.stringify({ email: users().admin.email, password: users().admin.password }));
  await tokenOp.getByRole('button', { name: 'Execute' }).click();
  await expect(tokenOp.locator('.live-responses-table tbody .response-col_status').first()).toHaveText('200');
  const { access_token: jwt } = JSON.parse(await tokenOp.locator('.live-responses-table .microlight').first().textContent());

  await page.locator('button.authorize').first().click();
  const bearer = page.locator('.auth-container').filter({ hasText: 'bearerAuth' });
  await bearer.locator('input').fill(jwt);
  await bearer.locator('button.authorize').click(); // labelled "Apply credentials" for screen readers
  await page.locator('button.btn-done').first().click();

  const me = op('get', '/admin/me');
  await me.locator('.opblock-summary').click();
  await me.getByRole('button', { name: 'Try it out' }).click();
  await me.getByRole('button', { name: 'Execute' }).click();
  await expect(me.locator('.live-responses-table tbody .response-col_status').first()).toHaveText('200');
});
