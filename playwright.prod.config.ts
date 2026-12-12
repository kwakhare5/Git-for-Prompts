import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/**
 * Production-build E2E harness.
 *
 * REQUIRES `pnpm build` FIRST: this config runs `next start` and has no
 * compiler behind it. If `.next` is missing or stale, the webServer step fails.
 *
 * NEVER run this against Neon. The webServer is forced onto the local Docker
 * PostgreSQL instance and the config-load guards below refuse any non-local or
 * neon.tech DATABASE_URL. `.env.local` in this repo contains hosted Neon
 * credentials; the explicit webServer env wins over it.
 *
 * `next start -p 3100` does not take the `next dev` server lock, so a running
 * dev server on :3000 in another checkout does not conflict with this run.
 */

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/git_for_prompts';
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || LOCAL_DATABASE_URL;
const LOCAL_DATABASE_HOSTS = ['localhost', '127.0.0.1', '::1'];

/**
 * Minimal .env parser (KEY=value, optional `export`, single/double/backtick
 * quotes, comments). Values are never logged.
 */
function readEnvFile(fileName: string): Record<string, string> {
  const filePath = path.resolve(__dirname, fileName);
  let contents: string;
  try {
    contents = fs.readFileSync(filePath, 'utf8');
  } catch {
    return {};
  }

  const values: Record<string, string> = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    values[key] = rawValue.trim().replace(/^(['"`])([\s\S]*)\1$/, '$2');
  }
  return values;
}

function assertLocalDatabaseUrl(databaseUrl: string, label: string): void {
  if (!databaseUrl) {
    throw new Error(
      `E2E refused to start: ${label} is empty. It must be the local PostgreSQL URL ${LOCAL_DATABASE_URL}.`
    );
  }

  let host: string;
  try {
    host = new URL(databaseUrl).hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    throw new Error(
      `E2E refused to start: ${label} is not a valid URL. It must be the local PostgreSQL URL ${LOCAL_DATABASE_URL}.`
    );
  }

  if (host === 'neon.tech' || host.endsWith('.neon.tech')) {
    throw new Error(
      `E2E refused to start: ${label} points at hosted Neon host "${host}" (contains neon.tech). ` +
        `Tests and the Playwright prod server must use local PostgreSQL (${LOCAL_DATABASE_URL}). ` +
        `Do not run E2E against the hosted database.`
    );
  }

  if (!LOCAL_DATABASE_HOSTS.includes(host)) {
    throw new Error(
      `E2E refused to start: ${label} points at non-local host "${host}". ` +
        `Only localhost/127.0.0.1/::1 are allowed. Use ${LOCAL_DATABASE_URL}.`
    );
  }
}

const envLocalValues = readEnvFile('.env.local');

// E2E credentials are optional; when present in .env.local they are exposed to
// the test runner (never to the Next server). Dashboard specs skip visibly when
// they are absent. No auth bypass exists.
for (const key of ['E2E_TEST_EMAIL', 'E2E_TEST_PASSWORD'] as const) {
  if (!process.env[key] && envLocalValues[key]) {
    process.env[key] = envLocalValues[key];
  }
}

/**
 * The webServer override below is the only DATABASE_URL the Next process sees
 * (.env.local values never override an existing process env). Validate the
 * exact value we pass, and refuse to run if the shell exported a non-local
 * DATABASE_URL that E2E helpers could later pick up.
 */
assertLocalDatabaseUrl(TEST_DATABASE_URL, 'Playwright webServer DATABASE_URL');
if (process.env.DATABASE_URL) {
  assertLocalDatabaseUrl(process.env.DATABASE_URL, 'inherited DATABASE_URL');
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'pnpm exec next start -p 3100',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: TEST_DATABASE_URL,
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
