/**
 * E2E tests for authenticated dashboard flows.
 *
 * Requirements (see e2e/README.md):
 * - Playwright starts the Next dev server on http://localhost:3100 against local
 *   PostgreSQL (enforced by playwright.config.ts; Neon is refused).
 * - A dedicated Clerk test user with password sign-in:
 *   E2E_TEST_EMAIL / E2E_TEST_PASSWORD in the environment or .env.local.
 *
 * There is no auth bypass. When the credentials are absent every test in this
 * file is reported as SKIPPED with the reason below, never silently passed.
 *
 * Covered flows:
 * - Sign in through Clerk
 * - Create a prompt, save its first version, verify v1 / snapshot count
 * - See the prompt on the dashboard
 * - Delete the prompt (cleanup; the UI supports deletion)
 * - Generate an API key, then two-step revoke it (cleanup)
 */

import { test, expect, type Page, type TestInfo } from '@playwright/test';

const MISSING_CREDENTIALS_REASON =
  'Missing E2E_TEST_EMAIL / E2E_TEST_PASSWORD. Dashboard tests need a dedicated Clerk ' +
  'test user (password sign-in enabled). See e2e/README.md. No auth bypass exists, so ' +
  'these tests are skipped instead of passed.';

function hasE2ECredentials(): boolean {
  return Boolean(process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);
}

test.skip(!hasE2ECredentials(), MISSING_CREDENTIALS_REASON);

// ─── Auth helpers ─────────────────────────────────────────────────────────────

function requireCredentials(): { email: string; password: string } {
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) {
    throw new Error(
      'E2E_TEST_EMAIL / E2E_TEST_PASSWORD are required for dashboard tests. See e2e/README.md.'
    );
  }
  return { email, password };
}

async function signIn(page: Page) {
  const { email, password } = requireCredentials();

  await page.goto('/sign-in');

  // Clerk hosted sign-in form.
  const emailField = page.getByLabel(/email/i);
  await expect(emailField).toBeVisible();
  await emailField.fill(email);
  await page.getByRole('button', { name: /^continue$/i }).click();

  // A password field only appears when the Clerk instance allows password
  // sign-in for this user. Fail with a clear message instead of hanging.
  const passwordField = page.getByLabel(/^password$/i);
  try {
    await expect(passwordField).toBeVisible({ timeout: 15_000 });
  } catch {
    throw new Error(
      'Clerk did not show a password field after the email step. The E2E test user ' +
        'must be configured for password sign-in on the Clerk development instance (see e2e/README.md).'
    );
  }
  await passwordField.fill(password);
  await page.getByRole('button', { name: /^continue$/i }).click();

  await page.waitForURL(/\/dashboard(\/)?(\?.*)?$/, { timeout: 20_000 });
}

async function signOut(page: Page, testInfo: TestInfo) {
  try {
    const userButton = page
      .locator('[aria-label="Open user button"]')
      .or(page.getByRole('button', { name: /open user button/i }))
      .first();
    await userButton.click({ timeout: 10_000 });

    const signOutItem = page
      .getByRole('menuitem', { name: /sign out/i })
      .or(page.getByRole('button', { name: /sign out/i }))
      .or(page.getByText(/^sign out$/i))
      .first();
    await signOutItem.click({ timeout: 10_000 });

    await page.waitForURL(/\/$/, { timeout: 10_000 });
  } catch (error) {
    // Do not hide cleanup failures: log which test failed to sign out and why.
    const detail = error instanceof Error ? error.message.split('\n')[0] : String(error);
    console.warn(
      `[e2e] Sign-out cleanup failed for "${testInfo.title}": ${detail}. ` +
        'The browser context is closed anyway and this session is not reused by later tests.'
    );
    testInfo.annotations.push({ type: 'warning', description: `Sign-out failed: ${detail}` });
  }
}

// ─── Prompt lifecycle (serial: one prompt, created once and cleaned up) ───────

test.describe('Dashboard — prompt lifecycle', () => {
  test.describe.configure({ mode: 'serial' });

  const promptName = `E2E Test Prompt ${Date.now()}`;
  let promptUrl: string | undefined;
  let promptId: string | undefined;
  let promptDeleted = false;

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await signOut(page, testInfo);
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
    // Empty dashboards show "+ Create Blank Prompt"; populated ones show
    // "+ Create New Prompt". The starter-bundle action is a button, not a link.
    await page.getByRole('link', { name: /create (new|blank) prompt/i }).click();

    await page.getByLabel(/repository name/i).fill(promptName);
    await page.getByLabel(/description/i).fill('Created by the E2E suite');
    await page.getByRole('button', { name: /initialize prompt repository/i }).click();

    await page.waitForURL(/\/dashboard\/prompts\/[^/]+$/, { timeout: 20_000 });
    promptUrl = page.url();
    promptId = new URL(promptUrl).pathname.split('/').pop();

    await expect(page.getByRole('heading', { level: 1, name: promptName })).toBeVisible();
    await expect(page.getByText('No versions created yet for this prompt bundle.')).toBeVisible();
  });

  test('saves the first version and shows v1 in the timeline', async ({ page }) => {
    const url = requirePromptUrl();
    await page.goto(url);

    await page.getByRole('link', { name: /save new version/i }).click();
    await page.waitForURL(/\/edit$/, { timeout: 10_000 });

    // Monaco loads via a dynamic import; wait for it before typing.
    const editor = page.locator('.monaco-editor').first();
    await editor.waitFor({ state: 'visible', timeout: 30_000 });
    await editor.click();
    await page.keyboard.type('You are an E2E test assistant. Always respond helpfully.');

    await page.locator('#save-version-btn').click();
    await page.waitForURL(new RegExp(`/dashboard/prompts/${promptId}$`), { timeout: 20_000 });

    // Header badge + version timeline snapshot count.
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
    await page.getByRole('button', { name: /delete repository/i }).click();

    await page.waitForURL(/\/dashboard$/, { timeout: 15_000 });
    promptDeleted = true;
    await expect(page.locator('main').getByText(promptName)).toHaveCount(0);
  });
});

// ─── API keys (self-contained: generate, then two-step revoke for cleanup) ───

test.describe('Dashboard — API keys', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await signOut(page, testInfo);
  });

  test('generates a key, shows it once, and revokes it with two-step confirmation', async ({
    page,
  }) => {
    const keyName = `E2E Key ${Date.now()}`;
    await page.goto('/dashboard/api-keys');

    await page.locator('#api-key-name-input').fill(keyName);
    await page.locator('#generate-api-key-btn').click();

    // Full key is shown exactly once and starts with gfp_live_.
    await expect(page.locator('code').filter({ hasText: /^gfp_live_/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /copy key/i })).toBeVisible();

    // First revoke click asks for confirmation; Cancel dismisses without deleting.
    const revokeButton = page.getByRole('button', { name: `Revoke key "${keyName}"` });
    await revokeButton.click();
    await expect(page.getByText('Revoke?', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^cancel$/i }).click();
    await expect(page.getByText('Revoke?', { exact: true })).not.toBeVisible();

    // Second attempt confirms and cleans the key up.
    await revokeButton.click();
    await expect(page.getByText('Revoke?', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^confirm$/i }).click();
    await expect(page.getByText(keyName, { exact: true })).not.toBeVisible();
    await expect(page.getByText('Revoke?', { exact: true })).not.toBeVisible();
  });
});
