<div align="center">

  <a href="https://gitforprompts.vercel.app">
    <img src="public/icon.svg" alt="Git for Prompts logo" width="64" height="64" />
  </a>

  # Git for Prompts

  ### Prompt version control, repeat evaluations, judge calibration, and regression bisect.

  ![Version](https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge)
  ![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)
  ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue?style=for-the-badge&logo=typescript&logoColor=white)
  ![Next.js](https://img.shields.io/badge/Next.js-16.3.1-black?style=for-the-badge&logo=next.js)

</div>

A local-first CLI and web studio for versioning single-turn AI prompts and evaluating edits with statistics. Every save stores prompt text, model parameters, and output format together. Evaluations repeat each test case, isolate provider errors from failures, compare versions with bootstrap confidence intervals, check judge agreement against labelled outputs, and bisect regressions.

Live demo: [gitforprompts.vercel.app](https://gitforprompts.vercel.app). This is a portfolio and engineering demo, not a public SaaS.

## Core capabilities

- Immutable prompt bundles store system prompt, user template, model config (`provider`, `model`, `temperature`, `topP`, `maxTokens`), and response format in one version, with word-level and side-by-side diffs.
- Repeat-N evaluation runs execute each case multiple times (`-n 5`) and record provider or judge failures as `error`. Pass rates exclude errors, and runs above 10% errors are marked `UNRELIABLE`.
- Paired bootstrap comparisons run 2,000 case-level resamples to produce a 95% confidence interval and return `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- Judge calibration measures raw agreement, Cohen's kappa, and order-swap flip rates against blind-labelled outputs, while a 50/50 split reserves half the test cases as `held_out`.
- Regression bisect binary-searches `dev` version history using the same bootstrap verdict, stops when results are uncertain, and prints the word diff of the culprit edit.
- Cost and latency tracking records execution and judge token counts plus elapsed duration on every attempt, and sums them per run, compare, bisect, and judge check.

## Tech stack

- Web studio uses Next.js 16.3.1 (App Router), React 19.2.8, TypeScript 6.0, Tailwind CSS v4, and Monaco Editor.
- Workspace packages include `@gfp/core` (pure TypeScript engine) and `gitforprompts` (local CLI backed by `sql.js` SQLite).
- Backend uses PostgreSQL 16 with Drizzle ORM, Clerk auth, and an in-memory evaluation rate limit.
- Model providers support Groq, OpenRouter, and local Ollama. Tests run with Vitest 4.1.11 and Playwright.

## Quickstart (web studio)

You need Node.js 22.13 or later, pnpm 11.20.0, and Docker for local PostgreSQL on port `5432`.

```bash
git clone https://github.com/kwakhare5/git-for-prompts.git
cd git-for-prompts
pnpm install
cp .env.example .env.local
```

Set `DATABASE_URL` in `.env.local` to `postgresql://postgres:postgres@localhost:5432/git_for_prompts` and add your Clerk development keys. Leave `DATABASE_URL_UNPOOLED` empty locally. Then start PostgreSQL, push the schema, build `@gfp/core`, and start the dev server.

```bash
docker run -d --name gfp-postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=git_for_prompts \
  -p 5432:5432 postgres:16-alpine

pnpm db:push
pnpm --filter @gfp/core build
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Quickstart (CLI)

Build the CLI from this checkout to run the local commands below. The package on npm is an older release.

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

For quick checks during edits, run the [10-case Grocer smoke script](studies/grocer/README.md). To run a formal comparison, set your provider keys and run `node packages/cli/dist/index.js compare grocer-router 1 2 --runs 3 --concurrency 1`. See the [CLI guide](packages/cli/README.md) for override flags.

Comparisons require at least 10 paired cases and 90% coverage for a decisive verdict. A run with more than 10% errors returns `UNRELIABLE`. Reruns reuse compatible completed attempts rather than repeating work.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://postgres:postgres@localhost:5432/git_for_prompts`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk public key |
| `CLERK_SECRET_KEY` | Yes | Clerk secret key |
| `DATABASE_URL_UNPOOLED` | For pooled Neon URLs | Direct Neon URL for `drizzle-kit` |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | For hosted providers | Credentials for execution or judge models |
| `EXECUTION_PROVIDER` / `EXECUTION_MODEL` | Optional | Default execution provider and model |
| `EVALUATION_PROVIDER` / `EVALUATION_MODEL` | Optional | Default judge provider and model |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | Optional | Ollama server URL and fallback model |
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | Optional | Local Playwright Clerk test user |

## Verification and scripts

Integration tests run only against local PostgreSQL (`vitest.config.ts` and the Playwright configs reject Neon and non-local hosts). Build `@gfp/core` after changing its source before running tests or typechecks. See the [E2E guide](e2e/README.md) for Playwright credentials.

| Command | Action |
|---|---|
| `pnpm test` | Run Vitest unit, security, and local PostgreSQL integration tests |
| `pnpm lint` | Run ESLint across the workspace |
| `pnpm exec tsc --noEmit` | Run strict TypeScript check |
| `pnpm build` | Build `@gfp/core` and the Next.js production app |
| `pnpm test:e2e` | Run Playwright E2E against a dev server on port 3100 |
| `pnpm exec playwright test --config playwright.prod.config.ts` | Run Playwright E2E against the production build on port 3100 |
| `pnpm db:push` | Sync Drizzle schema to local PostgreSQL |

## Project layout

```text
├── packages/core/       # @gfp/core bundle, diff, stats, eval, and bisect engine
├── packages/cli/        # gitforprompts CLI and local sql.js SQLite storage
├── src/                 # Next.js studio app, /api/evals/* routes, Drizzle schema and queries
├── studies/             # Grocer router dataset and 10 version bundles (grocer/)
├── docs/                # api-security-matrix.md, threat-model.md, f8-study.md
└── e2e/                 # Playwright E2E specs
```

## Grocer router case study

The Grocer study holds 100 grocery routing cases in [studies/grocer/cases.json](studies/grocer/cases.json) and 10 real prompt commits (`v1` through `v10`, with a planted regression in `v9`). In the recorded initial 40-case runs (3 repeats per dev case), `v8` passed 60 of 60 attempts (`100.0%`) and `v9` passed 55 of 58 valid attempts (`94.8%`, 2 provider errors), giving `CAN'T TELL` (-5.0 points, 95% CI -15.0 to 0.0). On rerun, `v1` to `v8` returned `BETTER` (+20.0 points, CI +6.7 to +36.7), `v8` held-out passed 56 of 56 valid attempts (4 errors), and `judge-check` on 20 blind-labelled outputs scored 100.0% agreement (1.000 kappa, 0.0% order-swap flip). A 10-case smoke check caught `v9` routing a reorder request as `chat`.

Running `v1` through `v10` on the expanded 100-case set, running a paired held-out comparison, and collecting 40 self-labelled outputs remain for Phase 2. See the [Grocer study report](docs/f8-study.md).

## License

MIT © [Karan Wakhare](https://github.com/kwakhare5)
