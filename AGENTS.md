# AGENTS.md - Git for Prompts

Global rules: read C:\Users\kwakh\.agents\AGENTS.md first. This file adds project-specific rules. It can make global limits stricter, never looser. Do not repeat global rules here.

## 1. What this is
- One-line promise: Version control, staging, diffing, and automated testing studio for AI prompts (Launch Ready).
- What is out of scope: Live production external webhooks without SSRF validation; mock databases in integration runs.

## 2. Stack and commands
- Stack: Next.js 16.3.1 (Turbopack + App Router), React 19.2.8, TypeScript 6.0, Tailwind CSS v4 (`@tailwindcss/postcss` 4.3.3) + Monaco Editor, Neon PostgreSQL (`postgres` 3.4.9) + Drizzle ORM (`drizzle-orm` 0.45.2, `drizzle-kit` 0.31.10), Clerk (`@clerk/nextjs` 7.7.9), Upstash Redis (`@upstash/ratelimit`), Vitest 4.1.11, Playwright. Monorepo via pnpm (`@gfp/core` & `gitforprompts` CLI).
- Install: `pnpm install`
- Dev server: `pnpm dev`
- Test: `pnpm test` (unit, security and real-Postgres integration suite)
- Build: `pnpm build`
- Lint / typecheck: `pnpm lint`
- Database / seed: `pnpm db:push`
- Environment variable names: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DB_MAX_CONNECTIONS`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `CRON_SECRET`, `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`. No secrets or values.

## 3. Project rules
- Data contract: Drizzle ORM in `src/db/schema.ts` (prompts, versions, test_cases, runs, bundles).
- Invariants and gotchas:
  - Strict SSRF & Auth Guards: All user-supplied webhook URLs must route through `validateWebhookUrl()` in `src/lib/security/ssrf.ts`; prompt test executions call fixed Groq/OpenRouter provider URLs and take no user URLs. All DB mutations must pass auth checks in `src/lib/api-auth.ts`.
  - [2026-08-10] Direct DB mutations bypassed Clerk user context -> Always assert `getAuthUserId()` before querying Drizzle.
  - [2026-08-12] Unchecked external webhook URLs triggered SSRF warnings -> Route all user webhook URLs through `validateWebhookUrl()`.
  - [2026-08-13] Monaco editor theme flicker on initial load -> Synchronize theme initialization with `next-themes` mount state.
  - [2026-09-04] Prototype function leakage in variable interpolation -> Enforce `Object.hasOwn()` + `typeof === 'string'`.
  - [2026-09-06] Dummy Redis environment variables in CI -> Upstash rate limiter failed closed on expensive actions. Rely on in-process fallback in CI.
  - [2026-12-06] Duplicated page titles -> Pages set the bare title in metadata; the root layout template appends "· Git for Prompts". Never hardcode the brand suffix in page titles.
  - [2026-12-06] Starter bundle repeat click failed silently -> Unique (owner, name) index rejected the fixed `code-reviewer-v3` name. `createSamplePrompt()` now picks the next free `code-reviewer-v3[-N]` name and surfaces errors inline.
  - [2026-12-06] Landing hero replica must stay inert -> The framed preview is `inert` with one image role; never let links or controls inside it navigate or take focus.
  - Zero DB mocking: Integration tests run directly against local PostgreSQL container on port 5432.
- Strict types: No `any` or loose casts.
- Never commit secrets, passwords or API keys. Keep them in an untracked `.env` or environment variables.
- (Only with a database) Never modify or delete migrations that have already run.
- Security and privacy rules: Outbound prompt executions are firewalled; user data isolated by Clerk user context.

## 4. UI rules (only for projects with a UI)
- Design source of truth: `DESIGN.md` (Spotify-Style Neutral Dark palette, Lucide icons `strokeWidth={1.5}`, Instrument Serif headings at true weight 400, clean double-bezel card borders).
- Monaco Editor Theme Sync: Monaco editor tokens must sync with `globals.css` and `DESIGN.md`.
- Anti-AI Slop: High contrast typography, calibrated Lucide icons (`strokeWidth={1.5}`), clean spacing.
- Handle loading, empty and error states for every async call.
- Specialist skills: `C:\Users\kwakh\.agents\skills\neon-postgres` (Neon/Postgres), `library/stack/vercel-react-best-practices`, `library/ui-and-polish/` (`frontend-ui-engineering`, `accessibility-engineering`), and `library/verify-and-audit/security-audit`.

## 5. Surfaces and verification
- Screen or endpoint map: `/#features`, `/#workflow`, `/#about`, `/#faq`, `/about`, `/contact`, `/privacy`, `/developers`, `/sign-in`, `/dashboard`, `/dashboard/new`, `/dashboard/api-keys`, `/dashboard/webhooks`, `/api/v1/prompts`.
- Verification skills (project-only): `.agents/skills/full-verify` (test → lint → tsc → build → production E2E on :3100, local Postgres only) and `.agents/skills/visual-verify` (Playwright screenshots at 1440/390 with measured h1/overflow/44px/font checks).
- Done check: 295/295 passing unit, integration & security tests (`pnpm test`), `pnpm lint`, `pnpm exec tsc --noEmit`, and successful build (`pnpm build`); E2E via `playwright.prod.config.ts` after a build.

## 6. Project-specific stops
- Never bypass `validateWebhookUrl()` for user webhook URLs. Never alter live Clerk production keys without explicit permission.

## 7. Folder map
- `src/db/`: Drizzle ORM schema and migrations (`src/db/schema.ts`).
- `src/lib/actions/`: Server actions for prompt mutations and execution (incl. `sample.ts` starter bundle).
- `src/lib/security/`: SSRF validation and firewall (`ssrf.ts`).
- `src/components/`: UI components (`domain/dashboard` merged list module, `layout` sidebar/shell, `website` landing incl. `DashboardHeroScreen.tsx`).
- `packages/core/`: `@gfp/core` shared logic.
- `packages/cli/`: `gitforprompts` CLI tool.
- `.agents/skills/`: Project-only verification skills (`full-verify`, `visual-verify`).
- `e2e/`: Playwright specs; `playwright.config.ts` (dev :3100) and `playwright.prod.config.ts` (production build :3100).

## 8. Open decisions
- Clerk production keys: decision 2026-12-06 is to ship on the development instance until a custom domain exists (Clerk production needs DNS records you control). To finish later: `clerk deploy --domain <domain>`, add DNS records, set live keys in Vercel, redeploy.

## 9. Do not touch
- Locked migration history and applied schema definitions.
- Local Docker PostgreSQL database port mapping (5432).

## 10. Doc map
- `DESIGN.md`: Visual design specifications and tokens.
- `README.md`: Public repo documentation.
- `JOURNAL.md`: Work log and proofs.
