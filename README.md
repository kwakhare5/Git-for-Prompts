<div align="center">

  <a href="https://gitforprompts.vercel.app">
    <img src="public/icon.svg" alt="Git for Prompts Logo" width="72" height="72" />
  </a>

  # Git for Prompts

  ### *The local-first prompt package manager. Version, diff, and evaluate your AI prompts.*

  <br/>

  ![Version](https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge)
  ![License](https://img.shields.io/badge/license-MIT-green?style=for-the-badge)
  ![Language](https://img.shields.io/badge/Language-TypeScript-blue?style=for-the-badge&logo=typescript&logoColor=white)
  ![Framework](https://img.shields.io/badge/Next.js-16.3.1-black?style=for-the-badge&logo=next.js)
  ![Database](https://img.shields.io/badge/PostgreSQL-16-336791?style=for-the-badge&logo=postgresql&logoColor=white)

  <br/>

  <a href="#key-features">Features</a> &nbsp;·&nbsp;
  <a href="#getting-started">Quickstart</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#testing">Testing</a> &nbsp;·&nbsp;
  <a href="#demo-deployment">Demo</a>

</div>

---

A local-first prompt package manager and version control system for AI engineering. Version, diff, evaluate, and deploy prompts like production code.

Live demo: [gitforprompts.vercel.app](https://gitforprompts.vercel.app) — a portfolio project, not a production service.

Git for Prompts (`gitforprompts`) treats prompt templates, hyperparameter configs, tools, and output schemas as immutable, versioned code units. Keep prompt history in an in-process WebAssembly SQLite database, run regression evaluations in your terminal against your configured provider, and push to a collaborative cloud studio with transactional advisory locks.

## Key Features

- **Local-First SQLite Engine**: Snapshots, history, and diffs stay local. `npx gitforprompts init` provisions a WebAssembly-powered SQLite database in `.gitforprompts/` with zero native compilation dependencies.
- **Structured Prompt Bundles**: Versions track system prompts, user templates, variable interpolation (`{{var}}`), model parameters (provider, model, temperature, topP, maxTokens), tools, and response format schemas.
- **Monaco Diff Engine**: Visual side-by-side comparison with inline additions, deletions, variable highlights, and model config differences.
- **Automated Repeat-N Evals & Calibration**: Split test cases 50/50 (`dev` and `held_out`), run repeat evaluations (`-n`), compare prompt versions with bootstrap confidence intervals, check LLM judge agreement against human labels (Cohen's Kappa), and binary-search regressions with `bisect`.
- **Advisory-Locked Cloud Sync**: Synchronize local prompt snapshots with cloud PostgreSQL using transaction-level advisory locks (`pg_advisory_xact_lock`) to eliminate push collisions.
- **Zero Plaintext Key Storage**: Cloud API keys (`gfp_live_*`) are stored as one-way SHA-256 hashes. Local CLI tests execute using your local environment variables.

---

## Tech Stack

- **Framework**: Next.js 16.3.1 (Turbopack + App Router) + React 19.2.8 + TypeScript 6.0
- **Editor & UI**: Monaco Editor (`@monaco-editor/react`) + Tailwind CSS v4 + Lucide Icons
- **Database & ORM**: PostgreSQL 16 + Drizzle ORM (`drizzle-orm` 0.45.2, `drizzle-kit` 0.31.10)
- **Local CLI Database**: WebAssembly SQLite (`sql.js` ^1.14.2)
- **Authentication**: Clerk (`@clerk/nextjs` 7.7.9)
- **Rate Limiting**: Upstash Redis (`@upstash/ratelimit`, `@upstash/redis`) with in-memory fallback
- **Monorepo Architecture**: pnpm workspaces (`@gfp/core` shared domain engine + `gitforprompts` CLI)
- **Testing**: Vitest 4.1.11 (real PostgreSQL integration tests, zero internal DB mocks) + Playwright

---

## Prerequisites

- **Node.js**: `v20.0.0` or higher (`v22.x` recommended)
- **Package Manager**: `pnpm` `v9.0.0` or higher (`v11.x` recommended)
- **PostgreSQL**: `v15` or higher running locally (or via Docker on port `5432`)
- **LLM API Key** (optional, for test runs): Groq or OpenRouter API key

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/kwakhare5/git-for-prompts.git
cd git-for-prompts
```

### 2. Install Workspace Dependencies

```bash
pnpm install
```

### 3. Configure Environment Variables

Copy the example configuration to `.env.local`:

```bash
cp .env.example .env.local
```

Configure your local database connection and auth keys:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/git_for_prompts"
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
GROQ_API_KEY="gsk_..."
```

### 4. Start Local PostgreSQL Database

If you have Docker installed, start a container:

```bash
docker run -d \
  --name gfp-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=git_for_prompts \
  -p 5432:5432 \
  postgres:16-alpine
```

### 5. Apply Database Schema

Push the Drizzle schema directly to your PostgreSQL instance:

```bash
pnpm db:push
```

### 6. Build Shared Packages & Start Development Server

`pnpm build` compiles `@gfp/core` (the app imports its `dist/`, so this is required once before `pnpm dev`) and the Next.js app:

```bash
pnpm build
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Architecture

### Directory Structure

```
Git-for-Prompts/
├── packages/
│   ├── core/                        # @gfp/core: Bundles, diff, bisect, stats (Kappa & bootstrap compare), repeat eval runner
│   └── cli/                         # gitforprompts CLI: sql.js Wasm SQLite repo, offline version & eval commands
├── .agents/skills/                  # Project-only verification skills: full-verify + visual-verify
├── src/
│   ├── app/                         # Next.js 16.3.1 App Router
│   │   ├── (auth)/                  # Clerk authentication flows (sign-in, sign-up)
│   │   ├── (dashboard)/             # Authenticated workspace layout
│   │   │   └── dashboard/           # Prompt list, new prompt, API keys, prompt studio (overview/edit/diff/tests/compare/judge-check/bisect)
│   │   ├── (landing)/               # Landing page with inert studio preview
│   │   └── api/
│   │       ├── evals/               # NDJSON streaming endpoints: run, compare, judge-check, bisect
│   │       ├── status/              # Health check endpoint
│   │       └── v1/prompts/          # REST endpoints: list/resolve, create, latest snapshot, version commit
│   ├── components/
│   │   ├── auth/                    # Clerk auth panel + local dev fallback
│   │   ├── domain/                  # Studio feature modules (prompts/, diff/, evals/, dashboard/, api-keys/)
│   │   ├── layout/                  # Dashboard sidebar, account button, header breadcrumbs
│   │   └── website/                 # Landing sections, Navbar, hero-eval-preview (inert), tokens
│   ├── db/                          # Drizzle ORM schema and PostgreSQL client
│   └── lib/                         # Server actions, auth guards, eval orchestration, rate limiting
├── docker-compose.yml               # Local PostgreSQL container configuration
├── playwright.config.ts             # E2E on a dev server (:3100, local Postgres only)
├── playwright.prod.config.ts        # E2E on a production build (next start :3100, run pnpm build first)
└── vitest.config.ts                 # Hermetic Vitest test runner configuration (27 files, 277 tests)
```

### Request Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as Developer / CLI
    participant Web as Next.js Web / API (/api/v1)
    participant Auth as Clerk / API Key Auth
    participant DB as PostgreSQL (Drizzle ORM)

    User->>Web: POST /api/v1/prompts/:id/versions (Commit Version)
    Web->>Auth: Assert getAuthUserId() / SHA-256 API Key
    Auth-->>Web: Authenticated UserId
    Web->>DB: Begin Transaction & pg_advisory_xact_lock(promptId)
    DB-->>Web: Lock Acquired
    Web->>DB: Insert new version (versionNumber = max + 1)
    Web->>DB: Update prompts.currentVersionId
    Web-->>User: 201 Created (Immutable version snapshot)
```

### Data Flow

```
Local CLI (.gitforprompts/ SQLite Wasm)
   │
   ├── npx gitforprompts add    → Writes version snapshot to local SQLite
   ├── npx gitforprompts run    → Executes repeat-N test runs against local env LLM keys
   └── npx gitforprompts push   → Serializes bundle and calls POST /api/v1/prompts/:id/versions
                                     │
                                     ▼
                               Cloud PostgreSQL (Advisory Transaction Lock)
                                     │
                                     └── Serves GET /api/v1/prompts/:id/latest (Production API)
```

### Database Schema

```
prompts             → id, name, description, owner_id, is_public, current_version_id, created_at, updated_at
versions            → id, prompt_id, version_number, content, bundle (jsonb), commit_message, created_by, created_at, variables[]
test_cases          → id, prompt_id, name, input_text, expected_criteria, split ('dev' | 'held_out'), created_at
attempts            → id, version_id, test_case_id, run_number, status ('pass' | 'fail' | 'error'), actual_output, judge_reason, error_message, models, token/duration metrics, created_at
human_labels        → id, attempt_id (unique), label ('pass' | 'fail' | 'skip'), created_at
judge_checks        → id, prompt_id, judge_model, sample_size, raw_agreement, cohens_kappa, order_swap_flip_rate, repeat_flip_rate, created_at
compare_reports     → id, prompt_id, version_a_id, version_b_id, split, runs_per_case, verdict, gap_points, ci_low, ci_high, error_rate_a, error_rate_b, weak_judge_warning, created_at
held_out_runs       → id, prompt_id, version_id, compare_report_id, created_at
api_keys            → id, owner_id, name, key_prefix ('gfp_live_'), key_hash, key_lookup_hash (SHA-256), scopes[], revoked_at, expires_at, last_used_at, created_at
```

---

## Environment Variables

### Required

| Variable | Description | Example / Notes |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/git_for_prompts` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk public authentication key | `pk_test_...` or `pk_live_...` |
| `CLERK_SECRET_KEY` | Clerk secret backend key | `sk_test_...` or `sk_live_...` |

### Optional

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL_UNPOOLED` | Direct (non-pooled) Neon URL used by `drizzle-kit` for schema work | — |
| `DB_MAX_CONNECTIONS` | Max Postgres connections per app instance | `20` |
| `GROQ_API_KEY` | Groq LLM API key for automated test evaluations | — |
| `OPENROUTER_API_KEY` | OpenRouter LLM API key used as fallback for evaluations | — |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis URL for distributed rate limiting | In-memory fallback if unset |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis token | In-memory fallback if unset |
| `NEXT_PUBLIC_APP_URL` | Canonical URL of the web platform | `http://localhost:3000` |
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | Dedicated Clerk test user for Playwright (test-only, never shipped) | — |

---

## Available Scripts

| Command | Action |
|---|---|
| `pnpm dev` | Start local Next.js development server with Turbopack |
| `pnpm build` | Build `@gfp/core` and compile Next.js production build |
| `pnpm start` | Serve the production build |
| `pnpm test` | Run complete Vitest suite (unit, BOLA security, and real DB integration) |
| `pnpm test:coverage` | Same suite with coverage reporting |
| `pnpm test:e2e` | Playwright E2E against a dev server on :3100 (local Postgres only) |
| `pnpm exec tsc --noEmit` | TypeScript check across the workspace |
| `pnpm lint` | Run ESLint validation across the workspace |
| `pnpm db:push` | Push Drizzle schema changes directly to PostgreSQL |
| `pnpm kill` | Terminate dangling processes on development ports 3000 and 3001 |

---

## Testing

Git for Prompts enforces a strict zero-internal-mocking policy. Integration tests run directly against real database state in PostgreSQL to guarantee authorization guards, transaction advisory locks, and unique constraint invariants.

Tests run only against local PostgreSQL. The suite refuses to start if `DATABASE_URL` or `TEST_DATABASE_URL` points at a non-local host, so a hosted Neon URL in `.env.local` can never be mutated by tests. Set `TEST_DATABASE_URL` to override the default local test database (`postgresql://postgres:postgres@localhost:5432/git_for_prompts`).

### Running Tests

```bash
# Run all 277 integration & unit tests (27 files)
pnpm test

# Run tests in watch mode during development
pnpm test -- --watch

# Run a specific test suite
pnpm test src/lib/__tests__/authorization-bola.test.ts
```

### Test Organization (27 Test Files, 277 Passing Tests)

- **Security & Authorization**:
  - `src/lib/__tests__/authorization-bola.test.ts`: Cross-tenant Broken Object Level Authorization (BOLA) security matrix verifying tenant isolation across prompts, versions, API keys, and test cases.
  - `src/lib/__tests__/api-auth.test.ts`: SHA-256 API key authentication, scope permissions, and expiration checks against live PostgreSQL.
  - `src/lib/__tests__/api-key-lifecycle.test.ts`: Key generation limits (`MAX_ACTIVE_KEYS_PER_USER = 10`) and soft-revocation checks.
  - `src/lib/__tests__/rate-limit.test.ts`: Upstash Redis rate limiting and deterministic in-process eviction fallback.
- **Database & Server Actions**:
  - `src/lib/actions/__tests__/actions.test.ts`: Server action mutations for prompt repositories, bundles, and versions.
  - `src/lib/actions/__tests__/test-cases.test.ts`: Bulk JSON/CSV test case imports and seeded dev/held-out splitting.
  - `src/lib/__tests__/db-storage.test.ts`: PostgreSQL `StorageAdapter` persistence for attempts, labels, judge checks, compares, and held-out logs.
  - `src/lib/__tests__/database-correctness.test.ts`: Advisory locking (`pg_advisory_xact_lock`) and JSONB bundle preservation.
  - `src/lib/__tests__/concurrency.test.ts`: Parallel push conflict avoidance and sequential version numbering.
- **REST APIs & Schemas**:
  - `src/lib/__tests__/api-prompts.test.ts`, `api-prompts-latest.test.ts`, `api-prompt-versions.test.ts`: REST endpoint verification for prompt creation, version retrieval, and pushes.
  - `src/lib/__tests__/validations.test.ts`: Zod schema validation rules for inputs, model hyperparameters, and bundles.
- **CLI & Core Engine**:
  - `packages/cli/src/__tests__/`: SQLite Wasm repository lifecycle, local/remote commands, and CLI eval runners (`run`, `compare`, `label`, `judge-check`, `bisect`).
  - `packages/core/src/__tests__/`: Bundle serialization, variable interpolation (`{{var}}`), diffing, bulk import, statistics (`compareVersions`, `computeJudgeAgreement`, `computeFlipRate`), repeat-N evals, and bisect.

### Browser E2E (Playwright)

- `pnpm test:e2e` starts a dev server on port `3100` against local PostgreSQL (refuses Neon) and runs the landing + authenticated dashboard specs. It cannot run while another `next dev` holds this directory.
- Production mode: `pnpm build`, then `pnpm exec playwright test --config playwright.prod.config.ts` — starts `next start -p 3100` instead of a dev server.
- Dashboard specs sign in through Clerk with the dedicated test user (`E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD`, dev-instance second factor `424242`). Missing credentials make the specs skip visibly, never pass silently.

### Verification Skills (`.agents/skills`)

Project-only skills an agent can invoke for honest proof:

- `full-verify` — runs the complete local gate in order: `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`, then the production E2E suite on :3100; refuses non-local databases and reports each command's exit code.
- `visual-verify` — Playwright screenshots at 1440 and 390 for every route, plus measured checks (one visible h1, no horizontal overflow, 44px phone targets, no sub-12px text, font families, no uppercase-tracked labels, no mono outside literal code).

---

## Demo deployment

### Current Demo Status

- Live demo at [gitforprompts.vercel.app](https://gitforprompts.vercel.app) on Vercel, backed by Neon PostgreSQL.
- Deployed with `npx vercel --prod`; a `git push` alone does not create a deployment.
- Clerk runs on the **development instance**. This is a portfolio project, so no production keys or custom domain are planned.

### Vercel (hosting)

1. Connect your repository to Vercel.
2. In Project Settings, set Build Command to `pnpm build`.
3. Add the required environment variables:
   - `DATABASE_URL`: Neon pooled PostgreSQL connection string (`-pooler` host).
   - `DATABASE_URL_UNPOOLED`: Neon direct connection string, used by Drizzle Kit for migrations.
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY`: Clerk development-instance keys.
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Upstash Redis instance.
4. Deploy with `npx vercel --prod`.

### Docker Self-Hosting

Deploy the complete stack (app + database) on your private server:

```bash
# Clone the repository
git clone https://github.com/kwakhare5/git-for-prompts.git
cd git-for-prompts

# Set environment variables
export NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_live_..."
export CLERK_SECRET_KEY="sk_live_..."

# Start containers
docker compose up -d
```

The application is accessible on port `3000`.

---

## Troubleshooting

### Database Connection Refused (`connect ECONNREFUSED 127.0.0.1:5432`)
Ensure your PostgreSQL instance is running:
```bash
docker ps -a
# If gfp-postgres is stopped:
docker start gfp-postgres
```

### Upstash Redis Rate Limiting Timeout
During offline local development or when Redis environment variables are unset, the system automatically falls back to an in-process memory map without failing user requests. For distributed multi-instance production environments, ensure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are populated.

### Pending Schema Updates
If schema definitions diverge from database state:
```bash
pnpm db:push
```

---

## License

MIT © [Karan Wakhare](https://github.com/kwakhare5)
