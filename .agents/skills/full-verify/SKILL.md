---
name: full-verify
description: Use when finishing work in Git for Prompts and you need the complete local done-check (tests, lint, types, build, production E2E) run safely on local PostgreSQL and reported honestly, command by command.
---

# Full verification (Git for Prompts)

Run the whole done-check for this repo, in order, on local PostgreSQL only, and report exactly what ran.

## Guardrail: local PostgreSQL only, never Neon

- Every test and every server must use `postgresql://postgres:postgres@localhost:5432/git_for_prompts`.
- Refuse Neon. `.env.local` holds a hosted Neon URL; it must never reach a test or a server.
  `vitest.config.ts` and both Playwright configs already validate the DB host and throw on
  `*.neon.tech` or a non-local host. Do not bypass, edit or weaken those guards.
- If the shell exports `DATABASE_URL` or `TEST_DATABASE_URL`, verify the host is
  `localhost` / `127.0.0.1` / `::1` before running anything. Unset it if it is not.
- The local Docker container (`gfp-postgres`, port 5432, database `git_for_prompts`) must be running and migrated.

## Command sequence (stop at the first failure)

Before the sequence, run `pnpm --filter @gfp/core build`. The tests import the built
workspace package, which may be stale after a checkout or merge.

1. `pnpm test` — Vitest: unit, security and real-Postgres integration suites.
2. `pnpm lint` — ESLint.
3. `pnpm exec tsc --noEmit` — strict typecheck, must stay clean.
4. `pnpm build` — builds `@gfp/core` then `next build`. Step 5 needs this build.
5. `pnpm exec playwright test --config playwright.prod.config.ts` — E2E against `next start`.

Do not reorder. Do not run step 5 without a fresh step 4.

## Late E2E server notes

- A running `next dev` on :3000 in the main checkout holds the Next dev-server lock
  (only one dev server per project). The prod config does NOT use `next dev`: it runs
  `pnpm exec next start -p 3100` against the step-4 build, so it does not conflict with :3000.
- Port 3100 must be free (`reuseExistingServer: false`). The config forces
  `DATABASE_URL` to the local URL for the server and refuses to start otherwise.
- A stale or missing `.next` build fails the webServer step — rerun `pnpm build`.

## E2E credentials

- The Playwright configs read `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` from `.env.local`
  (or the environment) and pass them only to the test runner.
- The Clerk dev-instance test user (`+clerk_test`) needs the fixed second-factor code
  `424242`; `e2e/dashboard.spec.ts` fills it automatically.
- NEVER print, echo, log or commit these values.
- Missing credentials make the dashboard specs report **skipped** (with the reason), never passed.

## Scripted runner

`node .agents/skills/full-verify/scripts/verify.mjs` runs the five steps in order, stops at
the first failure, and prints a report table (command, exit code, test counts, skipped steps).
It appends `--reporter=list` to the Playwright command so pass/skip counts reach the console.
It refuses to start when `DATABASE_URL` / `TEST_DATABASE_URL` points at a non-local host.
Run the individual commands by hand if you need full output; the runner prints tails on failure.

## Report

After the run, state for each command:

- the exact command and its exit code;
- test counts (for example, `Tests N passed (N)`, Playwright `N passed / M skipped`);
- anything skipped and why (missing E2E credentials, build failed, port 3100 busy, etc.).

Never claim a pass without the recorded exit code. If a step did not run, say so plainly.
