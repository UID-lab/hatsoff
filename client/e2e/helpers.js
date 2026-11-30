// Shared helpers for the browser tests.
import fs from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';

/** The test users created by server/test/e2e-env.js: admin, logout, forgot. */
export const users = () => JSON.parse(process.env.E2E_USERS || '{}');
export const fixture = (name) => path.join(process.env.E2E_FIXTURES, name);

/** The message (toast) that contains text. */
export const toast = (page, text) => page.locator('[aria-live="polite"]').getByText(text).first();

export async function login(page, { email, password }) {
  await page.goto('/admin/login');
  await page.getByRole('heading', { name: 'Log in' }).waitFor();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
}

/** A JWT for the admin API (Authorization: Bearer). */
export async function token(request, user = users().admin) {
  const res = await request.post('/api/admin/token', { data: { email: user.email, password: user.password } });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).access_token;
}

/** Calls the admin API with a token; returns { status, body }. */
export async function api(request, jwt, method, url, data) {
  const res = await request.fetch(`/api/admin${url}`, { method, headers: { Authorization: `Bearer ${jwt}` }, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}

/** The newest password-reset link printed in the test server's log (no SMTP in tests). */
export function lastResetLink() {
  const log = fs.readFileSync(process.env.E2E_SERVER_LOG, 'utf8');
  return [...log.matchAll(/https?:\/\/\S+\/admin\/reset-password#token=[A-Za-z0-9_-]+/g)].pop()?.[0] ?? null;
}

/** Collects JavaScript errors on the page (failed requests the tests cause on purpose are ignored). */
export function collectErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  return errors;
}

/** A page section of the facilities page, via the API: { pageId, sections: [...] }. */
export async function facilitiesSections(request, jwt) {
  const { body } = await api(request, jwt, 'GET', '/tables/page_sections/rows');
  const pageId = body.options.page_id.find((o) => o.slug === 'facilities').value;
  return { pageId, sections: body.rows.filter((r) => r.page_id === pageId) };
}
