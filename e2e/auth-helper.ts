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

  const emailField = page.getByLabel(/email/i);
  await expect(emailField).toBeVisible();
  await emailField.fill(email);
  await page.getByRole('button', { name: /^continue$/i }).click();

  // Password field only appears when the Clerk instance allows password sign-in for this user.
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

  // Dev-instance test emails (+clerk_test) accept fixed OTP 424242 for second factor.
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
