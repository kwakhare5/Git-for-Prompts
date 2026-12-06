import { test, expect } from '@playwright/test';

test.describe('Landing Page Interactive Widgets', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('Hero Section - Verify Heading and Dashboard CTA', async ({ page }) => {
    const heading = page.getByRole('heading', { name: 'Git for your AI prompts' });
    await expect(heading).toBeVisible();

    // Both the hero and the FAQ banner link to the dashboard; assert the hero CTA.
    const cta = page.getByRole('link', { name: /open dashboard/i }).first();
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute('href', '/dashboard');
  });

  test('Dashboard Hero Replica - Verify Metric Cards and Demo Prompts', async ({ page }) => {
    // Metric cards rendered by the real dashboard overview component.
    await expect(page.getByText('Total prompts', { exact: true })).toBeVisible();
    await expect(page.getByText('Total versions', { exact: true })).toBeVisible();
    await expect(page.getByText('Avg pass rate', { exact: true })).toBeVisible();
    await expect(page.getByText('API credentials', { exact: true })).toBeVisible();

    // The framed preview is an inert picture of a populated dashboard: the
    // fixture asks for starter-bundle-shaped data and nothing inside can take
    // focus or navigate.
    const preview = page.locator(
      '[role="img"][aria-label*="Preview of the Git for Prompts dashboard"]'
    );
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('inert', '');
    await expect(preview.getByText('code-reviewer-v3').first()).toBeVisible();
    await expect(preview.getByText('support-triage-agent').first()).toBeVisible();
  });

  test('Developer FAQ - Expand and Collapse Accordion Items', async ({ page }) => {
    const faqHeading = page.getByRole('heading', { name: 'Developer FAQ' });
    await expect(faqHeading).toBeVisible();

    // First question is open by default.
    const firstAnswer = page.getByText(
      /No\. Local evaluations use your local environment variables/
    );
    await expect(firstAnswer).toBeVisible();

    // Click second FAQ item to expand it.
    const secondQuestion = page.getByText('How does local-first SQLite versioning work?');
    await secondQuestion.click();

    const secondAnswer = page.getByText(
      'The CLI uses a lightweight SQLite database stored directly inside your project folder'
    );
    await expect(secondAnswer).toBeVisible();
  });
});
