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
- **Local-First CLI (`gitforprompts`)**: Stores versions, test cases, attempts, and labels in `.gitforprompts/bundles.db` via WebAssembly SQLite (`sql.js`). Groq and OpenRouter evaluations send requests to those providers.
- **Repeat-N Evals & Error Isolation**: Runs each case `N` times (`-n 5`), stores every attempt separately, and logs API/judge failures as `error` (excluded from pass rates; `>10%` errors marked `UNRELIABLE`).
- **Bootstrap Version Comparison**: Runs 2,000 paired case-level bootstrap resamples (`95%` CI) and reports `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- **Judge Calibration & 50/50 Split Guard**: Measures agreement and Cohen's Kappa against human labels, and measures judge consistency with order-swap and repeat checks. The split reserves half the cases for held-out evaluations.
- **Regression Bisect & Cloud Sync**: Searches version history on `dev` and shows a word diff when the comparisons identify a bad edit. Sync prompt versions between the local CLI and web studio with a scoped API key.

---

## Tech Stack

- **Web App**: Next.js 16.3.1 (App Router + Turbopack), React 19.2.8, TypeScript 6.0, Tailwind CSS v4, Monaco Editor
- **Packages**: pnpm workspace (`@gfp/core` engine + `gitforprompts` CLI with `sql.js`)
- **Backend & Auth**: PostgreSQL 16 + Drizzle ORM, Clerk auth, Upstash Redis rate limiting (with in-memory fallback)
- **Providers & Testing**: Groq, OpenRouter, or local Ollama; Vitest 4.1.11 + Playwright

---

## Quickstart (Web Studio)

Use Node.js 22.13 or later, pnpm 11.20.0, and Docker for local PostgreSQL on port `5432`.

```bash
git clone https://github.com/kwakhare5/git-for-prompts.git
cd git-for-prompts
pnpm install
cp .env.example .env.local
```

Set `DATABASE_URL` in `.env.local` to `postgresql://postgres:postgres@localhost:5432/git_for_prompts` and add your Clerk development keys. Leave `DATABASE_URL_UNPOOLED` empty for this local setup. Start PostgreSQL, set up the local schema, build the shared package, and start the dev server.

```bash
docker run -d --name gfp-postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=git_for_prompts \
  -p 5432:5432 postgres:16-alpine

pnpm db:push
pnpm --filter @gfp/core build
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Quickstart (CLI)

Build the CLI from this checkout to use the commands and behavior documented here. The version on npm is a separate release.

```bash
pnpm --filter @gfp/core build
pnpm --filter gitforprompts build
node packages/cli/dist/index.js init
node packages/cli/dist/index.js add grocer-router -b studies/grocer/versions/v08-2baa506.bundle.json -m "Grocer v8"
node packages/cli/dist/index.js add grocer-router -b studies/grocer/versions/v09-planted-regression.bundle.json -m "Grocer v9"
node packages/cli/dist/index.js test-import grocer-router studies/grocer/cases.json
node packages/cli/dist/index.js split grocer-router --seed 42
node packages/cli/dist/index.js diff grocer-router 1 2
```

For daily edits, use the [10-case Grocer smoke check](studies/grocer/README.md). Its preview uses zero model calls. For a formal run, choose an execution model and judge you have quota for, set the provider keys in your shell, then run `node packages/cli/dist/index.js compare grocer-router 1 2 --runs 3 --concurrency 1`. See the [CLI guide](packages/cli/README.md) for overrides.

Compare requires at least 10 paired cases and 90% coverage for a decisive verdict. It reports `UNRELIABLE` for more than 10% errors or when there are no usable pairs. A new comparison on 20 cases with three repeats and two versions may need 240 provider calls. Compatible completed attempts lower that count. Save held-out cases for the final check.

The CLI allows one writer per project. The web studio allows one active evaluation per prompt across Run, Compare, Bisect, and Judge Check. Retry after the active command finishes to reuse compatible saved attempts.

Cloud sync (optional):

```bash
node packages/cli/dist/index.js auth gfp_live_your_api_key
node packages/cli/dist/index.js push grocer-router
node packages/cli/dist/index.js pull grocer-router
```

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://postgres:postgres@localhost:5432/git_for_prompts`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk public key |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key |
| `DATABASE_URL_UNPOOLED` | For a pooled Neon URL | Direct Neon URL for `drizzle-kit` |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | For the selected hosted providers | Provider credentials for execution or judging |
| `EXECUTION_PROVIDER` / `EXECUTION_MODEL` | Optional | Fallback execution settings when the request and saved version lack a setting |
| `EVALUATION_PROVIDER` / `EVALUATION_MODEL` | Optional | Default judge settings |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Optional | Ollama server and fallback model |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional | Distributed rate limiting, with an in-memory fallback when unset |
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | Optional | Local Playwright Clerk test user |

---

## Verification & Scripts

Integration tests run against real local PostgreSQL only (`vitest.config.ts` and Playwright configs refuse Neon or non-local hosts).

Build `@gfp/core` before running tests or type checks after a fresh checkout or after updating its source. Authenticated browser tests require the dedicated Clerk test account in the [E2E guide](e2e/README.md).

| Command | Action |
|---|---|
| `pnpm test` | Run Vitest unit, security, and real-Postgres integration suite |
| `pnpm lint` | Run ESLint across the workspace |
| `pnpm exec tsc --noEmit` | Run strict TypeScript check |
| `pnpm build` | Build `@gfp/core` and Next.js production app |
| `pnpm test:e2e` | Run Playwright E2E against a dev server on `:3100` |
| `pnpm exec playwright test --config playwright.prod.config.ts` | Run Playwright E2E against the production build on port 3100 after `pnpm build` |
| `pnpm db:push` | Set up the schema in the disposable local database |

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

All three initial comparisons on 20 dev cases returned `CAN'T TELL` at three repeats per case. The smaller Grocer smoke check caught v9 routing a reorder as chat, with one provider rate limit on v8. An assistant review of 20 saved Grocer dev answers marked 19 pass and one fail for the same routing error.

Human calibration and a comparison on fresh held-out cases remain open. The report includes earlier held-out results, sample sizes, provider errors, and prior art. [F8 study report](docs/f8-study.md)

---

## License

MIT © [Karan Wakhare](https://github.com/kwakhare5)
