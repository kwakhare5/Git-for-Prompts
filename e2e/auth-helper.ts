import { expect, type Page } from '@playwright/test';

export const MISSING_CREDENTIALS_REASON =
  'Missing E2E_TEST_EMAIL / E2E_TEST_PASSWORD. Authenticated E2E tests need a dedicated Clerk ' +
  'test user (password sign-in enabled). See e2e/README.md. No auth bypass exists, so ' +
  'these tests are skipped instead of passed.';

export function hasE2ECredentials(): boolean {
  return Boolean(process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);
}

export async function signInWithClerk(page: Page) {
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;
  if (!email || !password) {
    throw new Error('E2E_TEST_EMAIL / E2E_TEST_PASSWORD are required. See e2e/README.md.');
  }

  await page.goto('/sign-in');

  const emailField = page.getByLabel(/^email$/i);
  await expect(emailField).toBeVisible({ timeout: 15_000 });
  await emailField.fill(email);

  const passwordField = page.getByLabel(/^password$/i);
  await expect(passwordField).toBeVisible();
  await passwordField.fill(password);

  await page.getByRole('button', { name: /^sign in$/i }).click();

  // Custom sign-in either redirects straight to /dashboard or transitions inline to Verification code.
  const codeField = page.getByLabel(/verification code/i);
  await Promise.race([
    page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 }),
    codeField.waitFor({ state: 'visible', timeout: 20_000 }),
  ]);

  if (await codeField.isVisible()) {
    // Dev-instance test emails (+clerk_test) accept fixed OTP 424242.
    await page.waitForTimeout(1500);
    await codeField.fill('424242');
    await page.getByRole('button', { name: /^verify$/i }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 });
  }

  if (!new URL(page.url()).pathname.startsWith('/dashboard')) {
    await page.goto('/dashboard');
    await page.waitForURL(/\/dashboard(\/)?(\?.*)?$/, { timeout: 20_000 });
  }
}
