# AGENTS.md - Git for Prompts

Global rules: read C:\Users\kwakh\.agents\AGENTS.md first. This file adds project-specific rules. It can make global limits stricter, never looser. Do not repeat global rules here.

## 1. What this is
- One-line promise: Honest AI prompt engineering studio: version control, repeat-N evaluations, bootstrap comparisons, judge calibration, and regression bisect.
- What is out of scope: Mock databases in integration runs; ungrounded UI/product claims without stored attempts.

## 2. Stack and commands
- Stack: Next.js 16.3.1 (Turbopack + App Router), React 19.2.8, TypeScript 6.0, Tailwind CSS v4 (`@tailwindcss/postcss` 4.3.3) + Monaco Editor, Neon PostgreSQL (`postgres` 3.4.9) + Drizzle ORM (`drizzle-orm` 0.45.2, `drizzle-kit` 0.31.10), Clerk (`@clerk/nextjs` 7.7.9), Vitest 4.1.11, Playwright. Monorepo via pnpm (`@gfp/core` & `gitforprompts` CLI).
- Install: `pnpm install`
- Dev server: `pnpm dev`
- Test: `pnpm --filter @gfp/core build` then `pnpm test` (unit, security and real-Postgres integration suite)
- Build: `pnpm build`
- Lint: `pnpm lint`; typecheck: `pnpm exec tsc --noEmit`
- Database schema sync: `pnpm db:push`
- Environment variable names: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DB_MAX_CONNECTIONS`, `TEST_DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `EXECUTION_PROVIDER`, `EXECUTION_MODEL`, `EVALUATION_PROVIDER`, `EVALUATION_MODEL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `E2E_TEST_EMAIL`, `E2E_TEST_PASSWORD`. No secrets or values.

## 3. Project rules
- Copy style: Simple, YC-style copy everywhere (all pages, whole project): use short, plain sentences and limited words so any visitor understands it in seconds. No unnecessary jargon, model names, internal flags, or dense technical terms unless essential.
- Data contract: Drizzle ORM in `src/db/schema.ts` (`prompts`, `versions`, `test_cases`, `attempts`, `human_labels`, `judge_checks`, `compare_reports`, `held_out_runs`, `evaluation_leases`).
- Invariants and gotchas:
  - Strict Auth & Isolation Guards: Server-action DB mutations assert `getAuthUserId()` (`src/lib/auth.ts`) and scope queries by `ownerId`. Evaluations use fixed Groq/OpenRouter endpoints or the configured Ollama endpoint.
  - [2026-08-10] Direct DB mutations bypassed Clerk user context -> Always assert `getAuthUserId()` before querying Drizzle.
  - [2026-08-13] Monaco editor theme flicker on initial load -> Synchronize theme initialization with `next-themes` mount state.
  - [2026-09-04] Prototype function leakage in variable interpolation -> Enforce `Object.hasOwn()` + `typeof === 'string'`.
  - [2026-09-06] Dummy Redis environment variables in CI -> Upstash rate limiter failed closed on expensive actions. Rely on in-process fallback in CI.
  - [2026-12-06] Duplicated page titles -> Pages set the bare title in metadata; the root layout template appends "· Git for Prompts". Never hardcode the brand suffix in page titles.
  - [2026-12-06] Landing hero replica must stay inert -> The framed preview (`hero-eval-preview.tsx`) is `inert` with one image role; never let links or controls inside it navigate or take focus.
  - Zero DB mocking: Integration tests run directly against local PostgreSQL container on port 5432.
- Strict types: No `any` or loose casts.
- Never commit secrets, passwords or API keys. Keep them in an untracked `.env` or environment variables.
- (Only with a database) Never modify or delete migrations that have already run.
- Security and privacy rules: Outbound prompt executions are firewalled; user data isolated by Clerk user context.

## 4. UI rules (only for projects with a UI)
- Design source of truth: `DESIGN.md` (Calm Dark SaaS palette: `#09090b` canvas, `#111113` cards, `#18181b` inset panels, `1px` `border-white/10`, `#284370` muted steel-blue action accent, Lucide icons `strokeWidth={1.5}`, Instrument Serif 400 headings).
- Monaco Editor Theme Sync: Monaco editor tokens must sync with `globals.css` and `DESIGN.md`.
- Anti-AI Slop: High contrast typography, calibrated Lucide icons (`strokeWidth={1.5}`), clean spacing.
- Handle loading, empty and error states for every async call.
- Specialist skills: `C:\Users\kwakh\.agents\skills\neon-postgres` (Neon/Postgres), `library/stack/vercel-react-best-practices`, `library/ui-and-polish/` (`frontend-ui-engineering`, `accessibility-engineering`), and `library/verify-and-audit/security-audit`.

## 5. Surfaces and verification
- Screen or endpoint map: `/#features`, `/#how-it-works`, `/#cli`, `/#faq`, `/sign-in`, `/sign-up`, `/dashboard`, `/dashboard/new`, `/dashboard/prompts/[id]` (`edit`, `diff`, `tests`, `compare`, `judge-check`, `bisect`), `/api/evals/*`.
- Verification skills (project-only): `.agents/skills/full-verify` (test → lint → tsc → build → production E2E on :3100, local Postgres only) and `.agents/skills/visual-verify` (Playwright screenshots at 1440/390 with measured h1/overflow/44px/font checks).
- Done check: passing unit, integration & security tests (`pnpm test`), `pnpm lint`, `pnpm exec tsc --noEmit`, and successful build (`pnpm build`); E2E via `playwright.prod.config.ts` after a build.

## 6. Project-specific stops
- Never alter live Clerk production keys without explicit permission. Never run test suites against a hosted/Neon database.

## 7. Folder map
- `src/db/`: Drizzle ORM schema, queries, and migrations (`src/db/schema.ts`, `src/db/queries.ts`).
- `src/lib/actions/`: Server actions for prompt mutations, versions, test cases, and labels (`prompts.ts`, `versions.ts`, `test-cases.ts`, `labels.ts`).
- `src/lib/`: Auth (`auth.ts`), eval server orchestration (`eval-server.ts`, `eval-lease.ts`, `ai-provider.ts`), in-memory eval rate limiting (`rate-limit.ts`), validation (`validations.ts`).
- `src/components/`: UI components (`domain/dashboard`, `domain/prompts`, `domain/evals`, `domain/diff`, `layout`, `website` incl. `hero-eval-preview.tsx`, `auth`).
- `packages/core/`: `@gfp/core` shared logic.
- `packages/cli/`: `gitforprompts` CLI tool.
- `.agents/skills/`: Project-only verification skills (`full-verify`, `visual-verify`).
- `e2e/`: Playwright specs; `playwright.config.ts` (dev :3100) and `playwright.prod.config.ts` (production build :3100).

## 8. Open decisions
- Clerk stays on the development instance. This is a resume/portfolio demo, so production keys and a custom domain are out of scope.

## 9. Do not touch
- Locked migration history and applied schema definitions.
- Local Docker PostgreSQL database port mapping (5432).

## 10. Doc map
- `PRD.md`: v1 product requirements and feature/study status.
- `ARCHITECTURE.md`: Monorepo structure, database schemas, and ADRs.
- `DESIGN.md`: Visual design specifications and tokens.
- `README.md`: Public repo documentation and setup guide.
- `JOURNAL.md`: Work log and proofs.
- `docs/api-security-matrix.md`, `docs/threat-model.md` & `docs/f8-study.md`: Security boundaries, threat model, and Grocer study measurements.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
