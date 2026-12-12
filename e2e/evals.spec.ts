/**
 * E2E tests for the Web Studio eval tabs (Tests, Compare, Judge Check, Bisect).
 *
 * Requirements:
 * - Playwright starts Next against local PostgreSQL.
 * - E2E_TEST_EMAIL / E2E_TEST_PASSWORD must be present in env or .env.local.
 *
 * When credentials are absent, all tests skip visibly rather than silently passing.
 */

import { test, expect } from '@playwright/test';
import { MISSING_CREDENTIALS_REASON, hasE2ECredentials, signInWithClerk as signIn } from './auth-helper';

test.skip(!hasE2ECredentials(), MISSING_CREDENTIALS_REASON);

test('authorizes the evaluation request before validating its payload', async ({ page }) => {
  const anonymous = await page.request.post('/api/evals/run', { data: {} });
  expect(anonymous.status()).toBe(401);

  await signIn(page);
  const signedInStatus = await page.evaluate(async () => {
    const response = await fetch('/api/evals/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    return response.status;
  });
  expect(signedInStatus).toBe(400);
});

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
    await page.getByLabel(/prompt name/i).fill(promptName);
    await page.getByRole('button', { name: /create prompt/i }).click();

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
    await expect(page.getByText(/Up to 10 execution calls and 10 judge calls/i)).toBeVisible();
  });

  test('navigates across Compare, Judge Check, and Bisect tabs cleanly', async ({ page }) => {
    if (!promptUrl) throw new Error('Prompt URL missing');

    const evaluationPosts: string[] = [];
    const appOrigin = new URL(promptUrl).origin;
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (request.method() === 'POST' && url.origin === appOrigin && url.pathname.startsWith('/api/evals/')) {
        evaluationPosts.push(url.pathname);
      }
    });
    await page.goto(promptUrl);
    const tabs = page.getByRole('navigation', { name: 'Prompt studio sections' });

    await tabs.getByRole('link', { name: /5\. Compare/i }).click();
    await expect(page).toHaveURL(`${promptUrl}/compare`);
    await expect(
      page.getByRole('heading', { name: /Need at least 2 versions to compare/i })
    ).toBeVisible();

    await tabs.getByRole('link', { name: /6\. Judge Check/i }).click();
    await expect(page).toHaveURL(`${promptUrl}/judge-check`);
    await expect(page.getByRole('heading', { name: 'Labelled Outputs' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Held-Out Run Log/i })).toBeVisible();

    await tabs.getByRole('link', { name: /7\. Bisect/i }).click();
    await expect(page).toHaveURL(`${promptUrl}/bisect`);
    await expect(
      page.getByRole('heading', { name: /Need at least 2 versions to bisect/i })
    ).toBeVisible();
    expect(evaluationPosts).toEqual([]);
  });

  test('cleans up the created prompt', async ({ page }) => {
    if (!promptUrl) throw new Error('Prompt URL missing');
    await page.goto(promptUrl);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete prompt/i }).click();
    await page.waitForURL(/\/dashboard$/, { timeout: 15_000 });
    promptDeleted = true;
  });
});
