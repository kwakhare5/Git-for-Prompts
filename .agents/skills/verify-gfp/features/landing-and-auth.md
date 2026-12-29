# Auth & redirect

## Sub-features
- Root route (`/`) redirects to `/dashboard` (signed-out users are redirected to `/sign-in` by Clerk middleware).
- Clerk sign-in (`/sign-in`) and sign-up (`/sign-up`) routes inside `AuthCardShell`.
- Auth middleware (`src/proxy.ts`) protecting `/dashboard/*` and `/api/evals/*`.

## How to get to it (user POV)
- Visit `http://localhost:3100/` signed out to confirm redirect to `/dashboard` → `/sign-in`.
- Request `/dashboard` or `POST /api/evals/run` signed out to confirm redirect / `401`.

## Driving it with Playwright
- Run `pnpm exec playwright test --config playwright.prod.config.ts e2e/evals.spec.ts` to verify evaluation routes authorize before validating payloads.
- Auth helper: `e2e/auth-helper.ts` reads `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` from `.env.local` and enters `424242` for the Clerk `+clerk_test` dev account.

## Gotchas
- Missing `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` causes auth specs to skip rather than pass.
