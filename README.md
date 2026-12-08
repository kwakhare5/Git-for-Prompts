<div align="center">

  <a href="https://gitforprompts.vercel.app">
    <img src="public/icon.svg" alt="Git for Prompts Logo" width="64" height="64" />
  </a>

  # Git for Prompts

  ### *Prompt version control, repeat evaluations, judge calibration, and regression bisecting.*

  ![Version](https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge)
  ![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)
  ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?style=for-the-badge&logo=typescript&logoColor=white)
  ![Next.js](https://img.shields.io/badge/Next.js-16.3.1-black?style=for-the-badge&logo=next.js)

</div>

---

A local-first prompt version control CLI and web studio for single-turn AI prompts. Version prompt templates alongside model parameters, run repeat evaluations, calibrate your AI judge against human labels, and bisect regressions.

Live demo: [gitforprompts.vercel.app](https://gitforprompts.vercel.app) — portfolio project and resume demo, not a public SaaS.

---

## Key Features

- **Immutable Prompt Bundles**: Every save snapshots system prompt, user template, `{{variables}}`, model config (`provider`, `model`, `temperature`, `topP`, `maxTokens`), tools, and response format.
- **Local-First CLI (`gitforprompts`)**: Stores versions, test cases, attempts, and labels offline in `.gitforprompts/bundles.db` via WebAssembly SQLite (`sql.js`).
- **Repeat-N Evals & Error Isolation**: Runs each case `N` times (`-n 5`), stores every attempt separately, and logs API/judge failures as `error` (excluded from pass rates; `>10%` errors marked `UNRELIABLE`).
- **Bootstrap Version Comparison**: Runs 2,000 paired case-level bootstrap resamples (`95%` CI) and reports `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- **Judge Calibration & 50/50 Split Guard**: Measures Cohen's Kappa + order-swap/repeat flip rates against human labels, and locks half of your test cases into `held_out` once.
- **Regression Bisect & Cloud Sync**: Binary-searches version history on `dev` to print the culprit word diff, and syncs snapshots to PostgreSQL via advisory-locked REST APIs (`gfp_live_*` SHA-256 keys).

---

## Tech Stack

- **Web App**: Next.js 16.3.1 (App Router + Turbopack), React 19.2.8, TypeScript 6.0, Tailwind CSS v4, Monaco Editor
- **Packages**: pnpm workspace (`@gfp/core` engine + `gitforprompts` CLI with `sql.js`)
- **Backend & Auth**: PostgreSQL 16 + Drizzle ORM, Clerk auth, Upstash Redis rate limiting (with in-memory fallback)
- **Providers & Testing**: Groq, OpenRouter, or local Ollama; Vitest 4.1.11 + Playwright

---

## Quickstart (Web Studio)

**Prerequisites:** Node.js `v20+` (`v22.x` recommended), `pnpm` `v11+`, and local Docker PostgreSQL on port `5432`.

```bash
git clone https://github.com/kwakhare5/git-for-prompts.git
cd git-for-prompts
pnpm install
cp .env.example .env.local
```

Start local PostgreSQL, push the schema, build `@gfp/core`, and start the dev server:

```bash
docker run -d --name gfp-postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=git_for_prompts \
  -p 5432:5432 postgres:16-alpine

pnpm db:push
pnpm build
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Quickstart (CLI)

```bash
npx gitforprompts init
gitforprompts add grocer-router -b prompt.bundle.json -m "baseline"
gitforprompts test-import grocer-router studies/grocer/cases.json
gitforprompts split grocer-router
gitforprompts run grocer-router -n 5
gitforprompts label grocer-router
gitforprompts judge-check grocer-router
gitforprompts compare grocer-router 1 2 -n 5
gitforprompts bisect grocer-router 1 5 -n 5
```

Cloud sync (optional):

```bash
gitforprompts auth gfp_live_your_api_key
gitforprompts push grocer-router
gitforprompts pull grocer-router
```

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://postgres:postgres@localhost:5432/git_for_prompts`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk public key |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key |
| `DATABASE_URL_UNPOOLED` | Optional | Direct Neon URL for `drizzle-kit` |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Optional | Free-tier LLM keys for eval runs (or use local Ollama) |
| `UPSTASH_REDIS_REST_URL` / `TOKEN` | Optional | Distributed rate limiting (falls back to in-memory if unset) |
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | Optional | Local Playwright Clerk test user |

---

## Verification & Scripts

Integration tests run against real local PostgreSQL only (`vitest.config.ts` and Playwright configs refuse Neon or non-local hosts).

| Command | Action |
|---|---|
| `pnpm test` | Run Vitest unit, security, and real-Postgres integration suite |
| `pnpm lint` | Run ESLint across the workspace |
| `pnpm exec tsc --noEmit` | Run strict TypeScript check |
| `pnpm build` | Build `@gfp/core` and Next.js production app |
| `pnpm test:e2e` | Run Playwright E2E against a dev server on `:3100` |
| `pnpm exec playwright test --config playwright.prod.config.ts` | Run Playwright E2E against `next start -p 3100` |
| `pnpm db:push` | Push Drizzle schema to PostgreSQL |

---

## Project Layout

```text
├── packages/core/       # @gfp/core shared bundle, diff, stats, eval, and bisect engine
├── packages/cli/        # gitforprompts CLI + local sql.js SQLite storage
├── src/                 # Next.js studio app, API routes (/api/v1/*, /api/evals/*), Drizzle schema
├── studies/             # Real-world prompt datasets & version bundles (grocer/, cfpb/)
├── docs/                # api-security-matrix.md, threat-model.md, f8-study.md
└── e2e/                 # Playwright E2E specs
```

---

## Case Studies (`F8`) & Prior Art

See [docs/f8-study.md](file:///d:/Git%20for%20Prompts/docs/f8-study.md) for measured `grocer-router` and `cfpb-triage` runs on free-tier Groq models (`3/3` comparisons returned `CAN'T TELL` at `N=3` on `20` dev cases, `0.459` vs `1.000` judge Kappa, and `39/60` `UNRELIABLE` TPD isolation on `cfpb-triage` held-out), explicit sample/quota limits, and prior-art credits (`promptbisect`, `Opik`, `GEPA`, `evalproof`, `flowprompt`, `promptfoo`, `Inspect`, `Langfuse`).

---

## License

MIT © [Karan Wakhare](https://github.com/kwakhare5)
