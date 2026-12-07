/**
 * E2E tests for the Web Studio eval tabs (Tests, Compare, Judge Check, Bisect).
 *
 * Requirements:
 * - Playwright starts Next against local PostgreSQL.
 * - E2E_TEST_EMAIL / E2E_TEST_PASSWORD must be present in env or .env.local.
 *
 * When credentials are absent, all tests skip visibly rather than silently passing.
 */

import { test, expect, type Page } from '@playwright/test';

const MISSING_CREDENTIALS_REASON =
  'Missing E2E_TEST_EMAIL / E2E_TEST_PASSWORD. Eval studio E2E tests need a dedicated Clerk ' +
  'test user (password sign-in enabled). See e2e/README.md.';

function hasE2ECredentials(): boolean {
  return Boolean(process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);
}

test.skip(!hasE2ECredentials(), MISSING_CREDENTIALS_REASON);

async function signIn(page: Page) {
  const email = process.env.E2E_TEST_EMAIL!;
  const password = process.env.E2E_TEST_PASSWORD!;

  await page.goto('/sign-in');

  const emailField = page.getByLabel(/email/i);
  await expect(emailField).toBeVisible();
  await emailField.fill(email);
  await page.getByRole('button', { name: /^continue$/i }).click();

  const passwordField = page.getByLabel(/^password$/i);
  await expect(passwordField).toBeVisible({ timeout: 15_000 });
  await passwordField.fill(password);
  await page.getByRole('button', { name: /^continue$/i }).click();

  await page.waitForFunction(
    () => {
      const path = window.location.pathname;
      return path.includes('factor-two') || path === '/' || path.startsWith('/dashboard');
    },
    undefined,
    { timeout: 20_000 }
  );

  if (page.url().includes('factor-two')) {
    const codeField = page.getByLabel(/verification code/i);
    await expect(codeField).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(2500);
    await codeField.fill('424242');
    await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 20_000 });
  }

  await page.goto('/dashboard');
  await page.waitForURL(/\/dashboard(\/)?(\?.*)?$/, { timeout: 20_000 });
}

test.describe('Eval Studio — Tests, Compare, Judge Check, Bisect', () => {
  test.describe.configure({ mode: 'serial' });

  const promptName = `E2E Eval Prompt ${Date.now()}`;
  let promptUrl: string | undefined;
  let promptDeleted = false;

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterAll(() => {
    if (promptUrl && !promptDeleted) {
      console.warn(`[e2e] Cleanup incomplete for prompt "${promptName}" (${promptUrl}).`);
    }
  });

  test('creates a prompt with v1 and manages test cases + 50/50 split', async ({ page }) => {
    await page.goto('/dashboard/new');
    await page.getByLabel(/repository name/i).fill(promptName);
    await page.getByRole('button', { name: /initialize prompt repository/i }).click();

    await page.waitForURL(/\/dashboard\/prompts\/[^/]+$/, { timeout: 20_000 });
    promptUrl = page.url();

    // Create v1
    await page.getByRole('link', { name: /save new version/i }).click();
    await page.waitForURL(/\/edit$/, { timeout: 10_000 });
    const editor = page.locator('.monaco-editor').first();
    await editor.waitFor({ state: 'visible', timeout: 30_000 });
    await editor.click();
    await page.keyboard.type('Convert grocery notes into JSON: {{input}}');
    await page.locator('#save-version-btn').click();
    await page.waitForURL(/\/dashboard\/prompts\/[^/]+$/, { timeout: 20_000 });

    // Navigate to 4. Tests
    await page.getByRole('link', { name: /4\. Tests/i }).click();
    await page.waitForURL(/\/tests$/, { timeout: 10_000 });
    await expect(page.getByRole('heading', { name: 'Repeat-Run Evaluation' })).toBeVisible();

    // Add single test case
    await page.getByRole('button', { name: /add case/i }).click();
    await page.getByPlaceholder(/mixed units order/i).fill('Grocer case 1');
    await page.getByPlaceholder(/2 kg onions and a litre of milk/i).fill('2 kg onions');
    await page.getByPlaceholder(/JSON listing onions/i).fill('Contains onions 2 kg');
    await page.getByRole('button', { name: /save test case/i }).click();
    await expect(page.getByText('Grocer case 1', { exact: true })).toBeVisible();

    // Bulk import JSON test cases
    await page.getByRole('button', { name: /import json \/ csv/i }).click();
    await page
      .getByPlaceholder(/Order 1/i)
      .fill(
        JSON.stringify([
          { name: 'Grocer case 2', inputText: '1L milk', expectedCriteria: 'Contains milk 1L' },
          { name: 'Grocer case 3', inputText: '3 apples', expectedCriteria: 'Contains apples 3' },
          { name: 'Grocer case 4', inputText: '500g rice', expectedCriteria: 'Contains rice 500g' },
        ])
      );
    await page.getByRole('button', { name: /import 3 cases/i }).click();
    await expect(page.getByText('Grocer case 4', { exact: true })).toBeVisible();

    // Run 50/50 split
    await page.getByRole('button', { name: /50\/50 split/i }).click();
    await expect(page.getByText(/Split locked \(2 dev · 2 held-out\)/i)).toBeVisible({
      timeout: 15_000,
    });
  });

  test('navigates across Compare, Judge Check, and Bisect tabs cleanly', async ({ page }) => {
    if (!promptUrl) throw new Error('Prompt URL missing');

    await page.goto(`${promptUrl}/compare`);
    await expect(
      page.getByRole('heading', { name: /Need at least 2 versions to compare/i })
    ).toBeVisible();

    await page.goto(`${promptUrl}/judge-check`);
    await expect(page.getByRole('heading', { name: 'Human Labeling' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Held-Out Run Log/i })).toBeVisible();

    await page.goto(`${promptUrl}/bisect`);
    await expect(
      page.getByRole('heading', { name: /Need at least 2 versions to bisect/i })
    ).toBeVisible();
  });

  test('cleans up the created prompt', async ({ page }) => {
    if (!promptUrl) throw new Error('Prompt URL missing');
    await page.goto(promptUrl);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete repository/i }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 15_000 });
    promptDeleted = true;
  });
});
