#!/usr/bin/env node
/**
 * Visual verification harness for Git for Prompts.
 *
 * Captures full-page screenshots at 1440x900 and 390x844 for every route and
 * measures: visible h1 count, horizontal overflow, interactive target heights
 * (44px mobile / 24px WCAG 2.2 AA desktop), text under 12px, font families
 * (Plus Jakarta Sans / Instrument Serif / mono only in code) and uppercase
 * letter-spaced labels.
 *
 * Usage:
 *   node .agents/skills/visual-verify/scripts/shoot.mjs \
 *     [--base http://localhost:3100] [--out .scratch/visual] [--no-auth]
 *
 * - Signs in through the real Clerk test user only when E2E_TEST_EMAIL and
 *   E2E_TEST_PASSWORD exist in .env.local (same flow as
 *   e2e/dashboard.spec.ts, factor-two code 424242). Credentials are never
 *   printed. `--no-auth` forces an anonymous run.
 * - Prints one JSON report to stdout; exits non-zero when violations exist.
 * - Only uses @playwright/test, which is already a repo dependency.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

const ROUTES = [
  '/',
  '/sign-in',
  '/dashboard',
  '/dashboard/new',
];

function parseArgs(argv) {
  const args = { base: 'http://localhost:3100', out: '.scratch/visual', auth: true };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--base' && argv[i + 1]) args.base = argv[++i];
    else if (arg === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (arg === '--no-auth') args.auth = false;
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node shoot.mjs [--base http://localhost:3100] [--out .scratch/visual] [--no-auth]'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  args.base = args.base.replace(/\/+$/, '');
  args.out = path.isAbsolute(args.out) ? args.out : path.resolve(ROOT, args.out);
  return args;
}

/** Minimal .env parser (same rules as playwright.config.ts). Values never logged. */
function readEnvFile(fileName) {
  const filePath = path.resolve(ROOT, fileName);
  let contents;
  try {
    contents = fs.readFileSync(filePath, 'utf8');
  } catch {
    return {};
  }
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    values[key] = rawValue.trim().replace(/^(['"`])([\s\S]*)\1$/, '$2');
  }
  return values;
}

/** Credentials come only from .env.local. They are never printed. */
function loadCredentials() {
  const envLocal = readEnvFile('.env.local');
  if (envLocal.E2E_TEST_EMAIL && envLocal.E2E_TEST_PASSWORD) {
    return { email: envLocal.E2E_TEST_EMAIL, password: envLocal.E2E_TEST_PASSWORD };
  }
  return null;
}

/** Prebuilt Clerk <SignIn /> flow matching e2e/auth-helper.ts (OTP 424242 for +clerk_test). */
async function signIn(page, base, credentials) {
  await page.goto(`${base}/sign-in`);

  const identifierField = page
    .locator('input[name="identifier"]')
    .or(page.getByLabel(/email/i))
    .first();
  await identifierField.waitFor({ state: 'visible', timeout: 20_000 });
  await identifierField.fill(credentials.email);

  const passwordField = page
    .locator('input[name="password"]')
    .or(page.getByLabel(/^password$/i))
    .first();
  if (!(await passwordField.isVisible())) {
    await page.getByRole('button', { name: /^continue$/i }).click();
    await passwordField.waitFor({ state: 'visible', timeout: 15_000 });
  }
  await passwordField.fill(credentials.password);

  await page.getByRole('button', { name: /^(continue|sign in)$/i }).first().click();

  const otpField = page
    .locator('input[autocomplete="one-time-code"], input[name="code"], input[aria-label*="verification code" i]')
    .first();
  await Promise.race([
    page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 }),
    otpField.waitFor({ state: 'visible', timeout: 20_000 }),
  ]);

  if (await otpField.isVisible()) {
    await page.waitForTimeout(1000);
    await otpField.fill('424242');
    const verifyButton = page.getByRole('button', { name: /^(continue|verify)$/i }).first();
    if (await verifyButton.isVisible().catch(() => false)) {
      await verifyButton.click().catch(() => {});
    }
    await page.waitForURL((url) => url.pathname.startsWith('/dashboard'), { timeout: 20_000 });
  }

  if (!new URL(page.url()).pathname.startsWith('/dashboard')) {
    await page.goto(`${base}/dashboard`);
    await page.waitForURL(/\/dashboard(\/)?(\?.*)?$/, { timeout: 20_000 });
  }
}

/** First prompt detail link on the dashboard, if any. */
async function findPromptHref(page) {
  try {
    const href = await page
      .getByRole('main')
      .locator('a[href^="/dashboard/prompts/"]')
      .first()
      .getAttribute('href', { timeout: 5000 });
    return href || null;
  } catch {
    return null;
  }
}

/** Runs inside the page: returns { h1Count, scrollWidth, innerWidth, violations }. */
function audit() {
  const violations = [];

  const isVisible = (el) => {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (Number.parseFloat(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const hasOwnText = (el) =>
    Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && (node.textContent || '').trim().length > 0
    );
  const snippet = (el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}> "${text}"`;
  };

  // 1. Exactly one visible h1.
  const h1Count = Array.from(document.querySelectorAll('h1')).filter(isVisible).length;
  if (h1Count !== 1) {
    violations.push(`h1: expected exactly 1 visible h1, found ${h1Count}`);
  }

  // 2. No horizontal overflow.
  const scrollWidth = document.documentElement.scrollWidth;
  const innerWidth = window.innerWidth;
  if (scrollWidth > innerWidth) {
    violations.push(`overflow: documentElement.scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`);
  }

  // 3. Interactive controls: >= 44px tall on mobile (< 768px), >= 24px tall on desktop (WCAG 2.2 AA).
  const minTargetHeight = innerWidth < 768 ? 44 : 24;
  const controlSelector =
    'a[href], button, input:not([type="hidden"]), select, textarea, ' +
    '[role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"]';
  const undersized = Array.from(document.querySelectorAll(controlSelector))
    .filter(isVisible)
    .map((el) => {
      const rect = el.getBoundingClientRect();
      return { el, height: Math.round(rect.height), width: Math.round(rect.width) };
    })
    .filter((item) => item.height < minTargetHeight);
  if (undersized.length > 0) {
    const examples = undersized
      .slice(0, 3)
      .map((item) => `${snippet(item.el)} ${item.width}x${item.height}`)
      .join('; ');
    violations.push(
      `touch: ${undersized.length} control(s) under ${minTargetHeight}px tall (e.g. ${examples})`
    );
  }

  // 4. No visible text below 12px.
  const textElements = Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (el.closest('script, style, noscript')) return false;
    return hasOwnText(el) && isVisible(el);
  });
  const tiny = textElements.filter(
    (el) => Number.parseFloat(window.getComputedStyle(el).fontSize) < 12
  );
  if (tiny.length > 0) {
    violations.push(
      `font-size: ${tiny.length} element(s) below 12px (e.g. ${tiny
        .slice(0, 3)
        .map(snippet)
        .join('; ')})`
    );
  }

  // 5a. Body/UI font is Plus Jakarta Sans.
  const bodyFont = window.getComputedStyle(document.body).fontFamily;
  if (!bodyFont.includes('Plus Jakarta Sans')) {
    violations.push(`font: body renders "${bodyFont}", expected Plus Jakarta Sans`);
  }

  // 5b. Display/section headings render Instrument Serif.
  const displayHeadings = Array.from(
    document.querySelectorAll('.type-display, .type-h1, .type-h2, .font-serif')
  ).filter(isVisible);
  const wrongSerif = displayHeadings.filter(
    (el) => !window.getComputedStyle(el).fontFamily.includes('Instrument Serif')
  );
  if (wrongSerif.length > 0) {
    violations.push(
      `font: ${wrongSerif.length} display heading(s) not Instrument Serif (e.g. ${wrongSerif
        .slice(0, 3)
        .map(snippet)
        .join('; ')})`
    );
  }

  // 5c. System mono only inside code/CLI/Monaco. DESIGN.md allows mono for
  // literal code and CLI commands even when the markup is a div/span,
  // so a mono element is fine when it is a code-like line, sits inside a mono
  // terminal/code block, or is a single identifier token.
  const monoPattern = /(ui-monospace|monospace|SFMono|Menlo|Consolas)/i;
  const codeLike = /^(\$|#|>)\s?|^\s*(npx|pnpm|npm|yarn|bun|git|curl|export|cd|cat|node|gitforprompts)\b/i;
  const hasCodeLine = (text) =>
    text
      .split(/\r?\n/)
      .some((line) => codeLike.test(line.trim()));
  const isCodeSurface = (el) => {
    let node = el;
    while (node && node !== document.body) {
      if (
        monoPattern.test(window.getComputedStyle(node).fontFamily) &&
        hasCodeLine(node.textContent || '')
      ) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  };
  const identifierToken = /^[a-z0-9]+(?:[._:/-][a-z0-9]+)+$/i;
  const monoOutsideCode = Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (!isVisible(el) || !hasOwnText(el)) return false;
    if (el.closest('code, pre, kbd, samp, textarea, .monaco-editor')) return false;
    if (!monoPattern.test(window.getComputedStyle(el).fontFamily)) return false;
    const text = (el.textContent || '').trim();
    if (hasCodeLine(text) || isCodeSurface(el)) return false;
    return !(identifierToken.test(text) && text.length <= 48);
  });
  if (monoOutsideCode.length > 0) {
    violations.push(
      `font: ${monoOutsideCode.length} UI element(s) use mono outside code (e.g. ${monoOutsideCode
        .slice(0, 3)
        .map(snippet)
        .join('; ')})`
    );
  }

  // 6. No uppercase letter-spaced labels on UI text.
  const trackedLabels = Array.from(document.querySelectorAll('body *')).filter((el) => {
    if (!isVisible(el) || !hasOwnText(el)) return false;
    if (el.closest('code, pre, kbd, samp')) return false;
    const style = window.getComputedStyle(el);
    if (style.textTransform !== 'uppercase') return false;
    const letterSpacing = Number.parseFloat(style.letterSpacing);
    return Number.isFinite(letterSpacing) && letterSpacing > 0;
  });
  if (trackedLabels.length > 0) {
    violations.push(
      `labels: ${trackedLabels.length} uppercase letter-spaced label(s) (e.g. ${trackedLabels
        .slice(0, 3)
        .map(snippet)
        .join('; ')})`
    );
  }

  return { h1Count, scrollWidth, innerWidth, violations };
}

function routeSlug(route) {
  if (route === '/') return 'home';
  return route
    .replace(/^\//, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/-+$/, '')
    .toLowerCase();
}

async function visitRoute(page, base, route, width, outDir, results) {
  const url = `${base}${route}`;
  const record = {
    route,
    width,
    finalUrl: null,
    screenshot: null,
    h1Count: null,
    scrollWidth: null,
    innerWidth: null,
    violations: [],
  };

  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45_000 });
    await page.waitForTimeout(400);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    record.finalUrl = page.url();

    const landedPath = new URL(page.url()).pathname;
    if (route.startsWith('/dashboard') && landedPath.startsWith('/sign-in')) {
      record.skipped = 'redirected to sign-in (run without --no-auth and with E2E credentials)';
      results.push(record);
      return;
    }

    const metrics = await page.evaluate(audit);
    record.h1Count = metrics.h1Count;
    record.scrollWidth = metrics.scrollWidth;
    record.innerWidth = metrics.innerWidth;
    record.violations = metrics.violations;

    const file = path.join(outDir, String(width), `${routeSlug(route)}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, fullPage: true });
    record.screenshot = file;
  } catch (error) {
    record.violations.push(`navigation failed: ${String(error.message || error).split('\n')[0]}`);
  }

  results.push(record);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const credentials = loadCredentials();
  const useAuth = args.auth && Boolean(credentials);
  const report = {
    base: args.base,
    out: args.out,
    widths: WIDTHS.map((size) => `${size.width}x${size.height}`),
    authenticated: useAuth,
    routes: [...ROUTES],
    skipped: [],
    results: [],
  };

  if (args.auth && !credentials) {
    report.skipped.push(
      'auth: E2E_TEST_EMAIL / E2E_TEST_PASSWORD not found in .env.local; dashboard routes will redirect'
    );
  }

  const browser = await chromium.launch({ headless: true });
  try {
    let storageState;
    let promptHref = null;

    if (useAuth) {
      const authContext = await browser.newContext({ viewport: WIDTHS[0] });
      const authPage = await authContext.newPage();
      authPage.setDefaultTimeout(15_000);
      try {
        await signIn(authPage, args.base, credentials);
        promptHref = await findPromptHref(authPage);
        storageState = await authContext.storageState();
        console.error('[visual-verify] signed in through Clerk');
      } catch (error) {
        report.skipped.push(
          `auth failed: ${String(error.message || error).split('\n')[0]}; continuing anonymously`
        );
        console.error('[visual-verify] sign-in failed, continuing anonymously');
      } finally {
        await authContext.close();
      }
    }

    if (promptHref) {
      report.routes.push(
        promptHref,
        `${promptHref}/tests`,
        `${promptHref}/compare`,
        `${promptHref}/judge-check`,
        `${promptHref}/bisect`
      );
    } else if (useAuth && storageState) {
      report.skipped.push('prompt detail flow: no prompt link found on /dashboard');
    }

    for (const size of WIDTHS) {
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        storageState: storageState || undefined,
      });
      context.setDefaultTimeout(15_000);
      const page = await context.newPage();
      for (const route of report.routes) {
        console.error(`[visual-verify] ${size.width}x${size.height} ${route}`);
        await visitRoute(page, args.base, route, size.width, args.out, report.results);
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const violationCount = report.results.reduce((sum, entry) => sum + entry.violations.length, 0);
  report.totals = {
    pages: report.results.length,
    violations: violationCount,
    skipped: report.results.filter((entry) => entry.skipped).length,
  };

  console.log(JSON.stringify(report, null, 2));
  process.exitCode = violationCount > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(`[visual-verify] fatal: ${String(error.message || error)}`);
  process.exitCode = 2;
});
