import { expect, test } from '@playwright/test';
import { latestVersion } from '@kalm-lang/specification';

test('serves the final specification and its migration companion', async ({ page }) => {
  await page.goto('/docs/specification/');
  await expect(page).toHaveURL(`/docs/specifications/${latestVersion}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(latestVersion);
  const response = await page.goto(`/docs/specifications/${latestVersion}/changes/`);
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`${latestVersion} changes`);
});

test('loads the home page and the match example without browser errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
  await page.goto('/examples/choose/');
  await expect(page).toHaveURL(/\/examples\/match\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test('keeps the learning path while excluding deferred quizzes', async ({ page, request }) => {
  await page.goto('/learn/');
  await expect(page.getByRole('link', { name: /learning path/i }).first()).toBeVisible();
  await expect(page.locator('a[href^="/learn/quizzes/"]')).toHaveCount(0);
  const search = await (await request.get('/search-index.json')).json();
  expect(JSON.stringify(search)).not.toContain('/learn/quizzes/');
  const raw = await (await request.get('/learn.md')).text();
  expect(raw).not.toContain('/learn/quizzes/');
  await page.goto('/learn/complete/');
  await expect(page.locator('a[href^="/learn/quizzes/"]')).toHaveCount(0);
});
