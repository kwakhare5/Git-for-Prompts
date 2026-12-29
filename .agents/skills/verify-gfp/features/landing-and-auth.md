# Landing & auth

## Sub-features
- Static marketing landing page (`/`) on a flat canvas with a tabbed `inert` studio preview (`HeroEvalPreview`: Overview, Compare, Judge check, Bisect), asymmetrical 6-card feature grid (`BentoGrid`), 2-column ruled workflow list, real CLI diff example, and plain-English FAQ.
- Clerk sign-in (`/sign-in`) and sign-up (`/sign-up`) routes inside `AuthCardShell`.
- Auth middleware (`src/proxy.ts`) protecting `/dashboard/*` and `/api/evals/*`.

## How to get to it (user POV)
- Visit `http://localhost:3100/` signed out.
- Click sign-in / sign-up links in the navbar or hero to reach `/sign-in` or `/sign-up`.
- Request `/dashboard` or `POST /api/evals/run` signed out to confirm redirect / `401`.

## Driving it with Playwright
- Run `node .agents/skills/visual-verify/scripts/shoot.mjs --base http://localhost:3100 --out .scratch/visual` for anonymous + authenticated checks of `/`, `/sign-in`, and redirects.
- Run `pnpm exec playwright test --config playwright.prod.config.ts e2e/evals.spec.ts` to verify evaluation routes authorize before validating payloads.
- Auth helper: `e2e/auth-helper.ts` reads `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` from `.env.local` and enters `424242` for the Clerk `+clerk_test` dev account.

## Gotchas
- The hero preview (`src/components/website/hero-eval-preview.tsx`) must remain `inert` with `role="img"` — controls inside it are decorative, not clickable.
- Landing metrics come from recorded results in `docs/f8-study.md`; never invent ungrounded numbers.
- Missing `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` causes auth specs to skip rather than pass.
