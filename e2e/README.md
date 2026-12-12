# E2E tests

Playwright specs that exercise the real app: public landing page and the
authenticated dashboard (Clerk). The harness is local-only.

## How it runs

`playwright.config.ts` starts the dev server itself; do not start one manually.

- Command: `pnpm exec next dev -p 3100`
- URL / `baseURL`: `http://localhost:3100`
- `reuseExistingServer: false` — port 3100 must be free, or the run fails.
- `DATABASE_URL` is forced to
  `postgresql://postgres:postgres@localhost:5432/git_for_prompts` in the
  dev-server environment. This overrides the Neon URL that lives in
  `.env.local` (Next.js never overwrites an existing process env value).
- A config-load guard validates the forced local URL, and refuses to run if the
  shell exported a non-local (or Neon) `DATABASE_URL`. Tests never touch the
  hosted Neon database.

Note: Next 16 allows only one dev server per project directory. If another
`next dev` is already running in this repo (for example on port 3000), the
harness cannot start its own and fails with "Another next dev server is already
running". Stop that server before running the harness — or use the production
config below, which starts `next start` and does not take the dev-server lock.

The local PostgreSQL container must be running with the checked-in base schema. Both configs default to `git_for_prompts`. Set `TEST_DATABASE_URL` to a separate local database to verify a branch whose schema differs from your existing local database. Both configs continue to reject non-local hosts.

## Production mode

`playwright.prod.config.ts` runs the same specs against a production build
instead of a dev server:

```bash
pnpm build
pnpm exec playwright test --config playwright.prod.config.ts
```

It starts `pnpm exec next start -p 3100` (build output required first), keeps
the identical local-database guard and credentials loading, and refuses to run
against Neon. Use it for the honest done-check; use the default config while
iterating on code.

## Dashboard auth requirement

Dashboard specs sign in through Clerk. They need a dedicated test user with
**password sign-in enabled** on the Clerk development instance:

- `E2E_TEST_EMAIL`
- `E2E_TEST_PASSWORD`

Put them in the environment or in `.env.local` (the config reads `.env.local`
for these two keys only; values are never printed).

The current test user was created through the Clerk Backend API with a
`+clerk_test` email. Clerk asks for a second factor on new devices; the spec
fills the fixed dev-instance code `424242`, and waits ~2.5s for Clerk to prepare
the code before submitting (submitting earlier shows "You need to send a
verification code"). Clerk's default after-sign-in URL is the marketing home, so
the spec then opens `/dashboard` explicitly.

There is no auth bypass and the middleware is not weakened. If the variables
are missing, every test in `e2e/dashboard.spec.ts` and `e2e/evals.spec.ts` is reported as **skipped**
with the reason "Missing E2E_TEST_EMAIL / E2E_TEST_PASSWORD ..." — it is not
silently passed. If Clerk does not offer a password step for the user, the
spec fails with a message saying the user must allow password sign-in.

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

- Prompts are created as `E2E Test Prompt <timestamp>` and deleted by the last
  test of the serial lifecycle block (the dashboard UI supports deletion, via a
  native confirm dialog).
- API keys are created as `E2E Key <timestamp>` and revoked in the same test
  (two-step Revoke/Confirm), which also acts as cleanup.
- If a run is interrupted before cleanup, the local database keeps the leftover
  prompt/key. That is safe: delete it from `/dashboard` or re-create the local
  database. Never point the harness at Neon.
