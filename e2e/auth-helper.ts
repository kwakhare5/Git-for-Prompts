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

  const identifierField = page
    .locator('input[name="identifier"]')
    .or(page.getByLabel(/email/i))
    .first();
  await expect(identifierField).toBeVisible({ timeout: 15_000 });
  await identifierField.fill(email);

  const passwordField = page
    .locator('input[name="password"]')
    .or(page.getByLabel(/^password$/i))
    .first();
  if (!(await passwordField.isVisible())) {
    await page.getByRole('button', { name: /^continue$/i }).click();
    await expect(passwordField).toBeVisible({ timeout: 15_000 });
  }
  await passwordField.fill(password);

  await page.getByRole('button', { name: /^(continue|sign in)$/i }).first().click();

  const otpField = page
    .locator('input[autocomplete="one-time-code"], input[name="code"], input[aria-label*="verification code" i]')
    .first();
  await Promise.race([
    page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 }),
    otpField.waitFor({ state: 'visible', timeout: 20_000 }),
  ]);

  if (await otpField.isVisible()) {
    // Dev-instance test emails (+clerk_test) accept fixed OTP 424242.
    await page.waitForTimeout(1000);
    await otpField.fill('424242');
    const verifyButton = page.getByRole('button', { name: /^(continue|verify)$/i }).first();
    if (await verifyButton.isVisible().catch(() => false)) {
      await verifyButton.click().catch(() => {});
    }
    await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 });
  }

  if (!new URL(page.url()).pathname.startsWith('/dashboard')) {
    await page.goto('/dashboard');
    await page.waitForURL(/\/dashboard(\/)?(\?.*)?$/, { timeout: 20_000 });
  }
}
