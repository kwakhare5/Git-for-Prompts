# E2E tests

These Playwright specs exercise the authenticated dashboard and Eval Studio
in Chromium. The app uses local PostgreSQL and a Clerk development instance.

## How it runs

`playwright.config.ts` starts the dev server itself; do not start one manually.

- Command: `pnpm exec next dev -p 3100`
- URL / `baseURL`: `http://localhost:3100`
- `reuseExistingServer: false` — port 3100 must be free, or the run fails.
- Playwright sets the server's `DATABASE_URL` from `TEST_DATABASE_URL`, which
  defaults to `postgresql://postgres:postgres@localhost:5432/git_for_prompts`.
  The explicit setting takes precedence over `.env.local`.
- A config-load guard validates the forced local URL, and refuses to run if the
  shell exported a non-local (or Neon) `DATABASE_URL`. Tests never touch the
  hosted Neon database.

Note: Next 16 allows only one dev server per project directory. If another
`next dev` is already running in this repo (for example on port 3000), the
harness cannot start its own and fails with "Another next dev server is already
running". Stop that server before running the harness — or use the production
config below, which starts `next start` and does not take the dev-server lock.

Start local PostgreSQL and apply the current schema, including the evaluation
lease table. Set `TEST_DATABASE_URL` to a separate local database if your
usual test database uses a different schema.

## Production mode

`playwright.prod.config.ts` runs the same specs against a production build
instead of a dev server:

```bash
pnpm build
pnpm exec playwright test --config playwright.prod.config.ts
```

It starts `pnpm exec next start -p 3100` with the same local database guard
and credential loading. Use this config for release verification and the
default config while iterating on code.

## Dashboard auth requirement

Dashboard specs sign in through Clerk. They need a dedicated test user with
**password sign-in enabled** on the Clerk development instance:

- `E2E_TEST_EMAIL`
- `E2E_TEST_PASSWORD`

Put them in the environment or in `.env.local` (the config reads `.env.local`
for these two keys only; values are never printed).

Use a Clerk development test address with the `+clerk_test` suffix. If
Clerk asks for a verification code, the helper waits 1.5 seconds before
entering the development test code `424242`. It checks for a dashboard redirect.

If either variable is missing, the dashboard and Eval Studio specs are
reported as **skipped**. If Clerk omits the password field, the sign-in
test fails while waiting for it.

## Commands

```bash
pnpm exec playwright install chromium   # once, if browsers are missing
pnpm exec playwright test               # all specs (starts the dev server)
pnpm exec playwright test e2e/dashboard.spec.ts
pnpm exec playwright test e2e/evals.spec.ts
pnpm exec playwright test --reporter=list   # console output with skip reasons
```

The default reporter is HTML; open `playwright-report/index.html` for details.

## Test data

- The dashboard suite creates an `Empty prompt <timestamp>` and deletes it
  before saving any versions. The serial lifecycle and Eval Studio suites
  also create prompts and delete them in their cleanup tests.
- API keys are created as `E2E Key <timestamp>` and revoked in the same test
  (two-step Revoke/Confirm), which also acts as cleanup.
- An evaluation-route check sends an invalid payload before and after sign-in
  to verify authentication and validation without starting a provider call.
- If a run is interrupted before cleanup, delete its leftover prompt or revoke
  its API key through the local dashboard.
