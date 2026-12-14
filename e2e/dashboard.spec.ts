import { test, expect } from '@playwright/test';
import { MISSING_CREDENTIALS_REASON, hasE2ECredentials, signInWithClerk as signIn } from './auth-helper';

test.skip(!hasE2ECredentials(), MISSING_CREDENTIALS_REASON);

test('deletes a prompt before its first version is saved', async ({ page }) => {
  await signIn(page);
  await page.goto('/dashboard/new');
  await page.getByLabel(/prompt name/i).fill(`Empty prompt ${Date.now()}`);
  await page.getByRole('button', { name: /create prompt/i }).click();
  await page.waitForURL(/\/dashboard\/prompts\/[^/]+$/, { timeout: 20_000 });
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: /delete prompt/i }).click({ timeout: 5000 });
  await page.waitForURL(/\/dashboard$/, { timeout: 15_000 });
});

test.describe('Dashboard — prompt lifecycle', () => {
  test.describe.configure({ mode: 'serial' });

  const promptName = `E2E Test Prompt ${Date.now()}`;
  let promptUrl: string | undefined;
  let promptId: string | undefined;
  let promptDeleted = false;

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterAll(() => {
    if (promptUrl && !promptDeleted) {
      console.warn(
        `[e2e] Cleanup test did not run or failed. Prompt "${promptName}" remains in the local ` +
          `database (${promptUrl}). Delete it from /dashboard if the run was interrupted.`
      );
    }
  });

  function requirePromptUrl(): string {
    if (!promptUrl) {
      throw new Error('Prompt URL is missing: the create test did not complete.');
    }
    return promptUrl;
  }

  test('creates a new prompt and lands on its detail page', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('main').getByRole('link', { name: /create prompt/i }).first().click();

    await page.getByLabel(/prompt name/i).fill(promptName);
    await page.getByLabel(/description/i).fill('Created by the E2E suite');
    await page.getByRole('button', { name: /create prompt/i }).click();

    await page.waitForURL(/\/dashboard\/prompts\/[^/]+$/, { timeout: 20_000 });
    promptUrl = page.url();
    promptId = new URL(promptUrl).pathname.split('/').pop();

    await expect(page.getByRole('heading', { level: 1, name: promptName })).toBeVisible();
    await expect(page.getByText('No versions saved yet for this prompt.')).toBeVisible();
  });

  test('saves the first version and shows v1 in the timeline', async ({ page }) => {
    const url = requirePromptUrl();
    await page.goto(url);

    await page.getByRole('link', { name: /save new version/i }).click();
    await page.waitForURL(/\/edit$/, { timeout: 10_000 });

    const editor = page.getByRole('region', { name: 'User template editor' }).locator('.monaco-editor');
    await editor.waitFor({ state: 'visible', timeout: 30_000 });
    await editor.click();
    await page.keyboard.type('You are an E2E test assistant. Always respond helpfully.');

    await page.locator('#save-version-btn').click();
    await page.waitForURL(new RegExp(`/dashboard/prompts/${promptId}$`), { timeout: 20_000 });

    await expect(page.locator('main').getByText('v1', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('1 snapshot')).toBeVisible();
    await expect(page.getByText(/Showing latest/i)).not.toBeVisible();
    await expect(page.getByRole('region', { name: 'Prompt content (read-only)' })).toBeVisible();
  });

  test('lists the created prompt on the dashboard', async ({ page }) => {
    requirePromptUrl();
    await page.goto('/dashboard');
    await expect(
      page.locator('main').getByRole('link', { name: promptName, exact: true }).first()
    ).toBeVisible();
  });

  test('deletes the prompt (cleanup) after native confirmation', async ({ page }) => {
    const url = requirePromptUrl();
    await page.goto(url);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /delete prompt/i }).click();

    await page.waitForURL(/\/dashboard$/, { timeout: 15_000 });
    promptDeleted = true;
    await expect(page.locator('main').getByText(promptName)).toHaveCount(0);
  });
});
