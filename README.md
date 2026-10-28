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
  <a href="#deployment">Deployment</a>

</div>

---

A local-first prompt package manager and version control system for AI engineering. Version, diff, evaluate, and deploy prompts like production code.

Live studio: [gitforprompts.vercel.app](https://gitforprompts.vercel.app)

Git for Prompts (`gitforprompts`) treats prompt templates, hyperparameter configs, tools, and output schemas as immutable, versioned code units. Keep prompt history in an in-process WebAssembly SQLite database, run regression evaluations in your terminal against your configured provider, and push to a collaborative cloud studio with transactional advisory locks.

## Key Features

- **Local-First SQLite Engine**: Snapshots, history, and diffs stay local. `npx gitforprompts init` provisions a WebAssembly-powered SQLite database in `.gitforprompts/` with zero native compilation dependencies.
- **Structured Prompt Bundles**: Versions track system prompts, user templates, variable interpolation (`{{var}}`), model parameters (provider, model, temperature, topP, maxTokens), tools, and response format schemas.
- **Monaco Diff Engine**: Visual side-by-side comparison with inline additions, deletions, variable highlights, and model config differences.
- **Automated Regression Evals**: Execute batch test cases against live models (Groq, OpenRouter, OpenAI, Anthropic, Ollama) and score responses against criteria.
- **Advisory-Locked Cloud Sync**: Synchronize local prompt snapshots with cloud PostgreSQL using transaction-level advisory locks (`pg_advisory_xact_lock`) to eliminate push collisions.
- **Zero Plaintext Key Storage**: Cloud API keys are stored as one-way SHA-256 hashes. Local CLI tests execute using your local shell environment variables.
- **Agent & MCP Ready**: MCP discovery manifest at `/.well-known/mcp.json` (also `/api/v1/mcp`) describes the prompt tool surface for autonomous agents; execution goes through the authenticated REST API. `llms.txt` and Markdown content negotiation round out agent-friendly access.
- **HMAC-Signed Webhooks**: Fire-and-forget `version.created` payloads with HMAC-SHA256 signatures to trigger downstream deployment pipelines. The `X-GFP-Signature: sha256=<hex>` header is HMAC-SHA256 of the raw body keyed by the SHA-256 hash of the webhook secret, so recipients hash the secret once before verifying.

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
│   ├── core/                        # @gfp/core: Domain bundle types, diff calculation, variable interpolation
│   └── cli/                         # gitforprompts CLI: sql.js WebAssembly SQLite repository, commands (init, add, run, diff, push, pull)
├── .agents/skills/                  # Project-only verification skills: full-verify (complete local gate) + visual-verify (measured UI proof)
├── src/
│   ├── app/                         # Next.js 16.3.1 App Router (16 pages + 8 API route handlers)
│   │   ├── (auth)/                  # Clerk authentication flows (sign-in, sign-up)
│   │   ├── (dashboard)/             # Authenticated workspace layout
│   │   │   └── dashboard/           # Studio dashboard: prompt repositories, versions, test runner, diff, API keys, webhooks
│   │   ├── (landing)/               # High-contrast marketing homepage with the inert dashboard replica
│   │   ├── about/, contact/, privacy/ # Static trust anchor pages & security disclosures
│   │   ├── developers/              # Public API documentation, CLI quickstart, & MCP instructions
│   │   └── api/                     # Edge & serverless API route handlers
│   │       ├── v1/prompts/          # REST endpoints: name resolution, prompt creation, latest snapshot, version commit
│   │       ├── v1/mcp/              # MCP Server manifest endpoint
│   │       └── cron/                # Scheduled regression tests handler
│   ├── components/
│   │   ├── domain/                  # Studio feature components (prompts/, diff/, testing/, dashboard/, api-keys/)
│   │   ├── layout/                  # Dashboard sidebar + shell, account button, feedback modal, header bars, relative time
│   │   └── website/                 # Landing sections, Navbar, DeveloperFooter, DashboardHeroScreen (inert replica), showcases
│   ├── db/                          # Drizzle ORM schema definitions and PostgreSQL connection client
│   └── lib/                         # Server actions, authentication guards, SSRF validator, rate limiting
├── public/                          # Static assets, icon.svg, llms.txt, openapi.json, .well-known/mcp.json
├── docker-compose.yml               # Local PostgreSQL container configuration
├── playwright.config.ts             # E2E on a dev server (:3100, local Postgres only)
├── playwright.prod.config.ts        # E2E on a production build (next start :3100, run pnpm build first)
└── vitest.config.ts                 # Hermetic Vitest test runner configuration (295 passing tests)
```

### Request Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor User as Developer / Agent
    participant Web as Next.js Web / API (/api/v1)
    participant Auth as Clerk / API Key Auth
    participant SSRF as SSRF Firewall (ssrf.ts)
    participant DB as PostgreSQL (Drizzle ORM)
    participant Model as LLM Provider (Groq / OpenRouter)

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
   ├── npx gitforprompts run    → Executes test cases against local environment LLM keys
   └── npx gitforprompts push   → Serializes bundle and calls POST /api/v1/prompts/:id/versions
                                     │
                                     ▼
                               Cloud PostgreSQL (Advisory Transaction Lock)
                                     │
                                     ├── Serves GET /api/v1/prompts/:id/latest (Production API)
                                     └── Triggers HMAC-SHA256 webhooks to subscriber URLs
```

### Database Schema

```
prompts
├── id (uuid, PK)
├── name (varchar(255), unique per owner)
├── description (text)
├── owner_id (varchar(255), Clerk userId, indexed)
├── is_public (boolean, default: false)
├── current_version_id (uuid, FK → versions.id)
├── test_schedule (varchar(10), 'daily' | 'weekly' | null)
├── last_scheduled_test_at (timestamp)
├── created_at (timestamp)
└── updated_at (timestamp)

versions (Immutable snapshots)
├── id (uuid, PK)
├── prompt_id (uuid, FK → prompts.id, cascade)
├── version_number (integer, sequential 1, 2, 3...)
├── content (text, prompt string / user template)
├── bundle (jsonb, PromptBundle: systemPrompt, modelConfig, tools, responseFormat)
├── commit_message (varchar(500))
├── created_by (varchar(255), Clerk userId)
├── created_at (timestamp)
└── variables (text[], extracted {{var}} tags)

test_cases
├── id (uuid, PK)
├── prompt_id (uuid, FK → prompts.id, cascade)
├── name (varchar(255))
├── input_text (text, input payload)
├── expected_criteria (text, evaluation assertion rule)
└── created_at (timestamp)

test_results
├── id (uuid, PK)
├── version_id (uuid, FK → versions.id, cascade)
├── test_case_id (uuid, FK → test_cases.id, cascade)
├── passed (boolean)
├── actual_output (text)
├── score (integer 0-100)
└── run_at (timestamp)

api_keys
├── id (uuid, PK)
├── owner_id (varchar(255), Clerk userId)
├── name (varchar(255))
├── key_prefix (varchar(10), "gfp_live_")
├── key_lookup_hash (varchar(64), SHA-256 for O(1) query)
├── scopes (text[], ['prompts:read', 'prompts:write', 'versions:write'])
├── revoked_at (timestamp, soft deletion)
├── expires_at (timestamp, optional expiry)
├── last_used_at (timestamp)
└── created_at (timestamp)

webhooks
├── id (uuid, PK)
├── owner_id (varchar(255), Clerk userId)
├── prompt_id (uuid, nullable: null = global account events)
├── url (varchar(2048), SSRF validated)
├── secret_hash (varchar(64), SHA-256 HMAC secret hash)
├── label (varchar(255))
└── created_at (timestamp)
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
| `CRON_SECRET` | Secret token to authenticate scheduled cron triggers | — |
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
# Run all 295 integration & unit tests (27 files)
pnpm test

# Run tests in watch mode during development
pnpm test -- --watch

# Run a specific test suite
pnpm test src/lib/__tests__/authorization-bola.test.ts
```

### Test Organization (27 Test Files, 295 Passing Tests)

- **Security & Authorization**:
  - `src/lib/__tests__/authorization-bola.test.ts`: Cross-tenant Broken Object Level Authorization (BOLA) security matrix verifying tenant isolation across prompts, versions, API keys, test cases, and webhooks.
  - `src/lib/__tests__/api-auth.test.ts`: SHA-256 API key authentication, scope permissions, and expiration checks against live PostgreSQL.
  - `src/lib/__tests__/api-key-lifecycle.test.ts`: Key generation limits (`MAX_ACTIVE_KEYS_PER_USER = 10`), revocation, and `lastUsedAt` write-throttling.
  - `src/lib/__tests__/ssrf.test.ts`: SSRF defense testing blocking private RFC1918 subnets, loopbacks, AWS/GCP metadata (`169.254.169.254`), and non-HTTP schemes.
  - `src/lib/__tests__/rate-limit.test.ts`: Upstash Redis rate limiting and in-memory fallback guards.
- **Database & Server Actions**:
  - `src/lib/__tests__/actions.test.ts`: Server action mutations for prompt repositories, bundles, versions, and webhooks.
  - `src/lib/actions/__tests__/sample.test.ts`: Starter-bundle action; three consecutive calls create distinct names (`code-reviewer-v3`, `-2`, `-3`) against the unique `(owner, name)` index.
  - `src/lib/__tests__/database-correctness.test.ts`: Advisory locking (`pg_advisory_xact_lock`) and JSONB bundle preservation.
  - `src/lib/__tests__/concurrency.test.ts`: Multi-threaded parallel push conflict avoidance and auto-increment version numbering.
  - `src/lib/actions/__tests__/tests.test.ts`: Evaluation test case execution, A/B version comparison, and metric assertion scoring.
- **REST APIs & Schemas**:
  - `src/app/api/v1/prompts/__tests__/`: REST endpoint verification for prompt creation, version retrieval, and variable interpolation.
  - `src/lib/__tests__/validations.test.ts`: Zod schema validation rules for inputs, model hyperparameters, and bundles.
- **CLI & Core Engine**:
  - `packages/cli/src/__tests__/cli-sqlite.test.ts`: WebAssembly SQLite repository creation, offline snapshot storage, and schema migrations.
  - `packages/core/src/__tests__/`: Bundle serialization, variable interpolation (`{{var}}`), and semantic diff computation.

### Browser E2E (Playwright)

- `pnpm test:e2e` starts a dev server on port `3100` against local PostgreSQL (refuses Neon) and runs the landing + authenticated dashboard specs. It cannot run while another `next dev` holds this directory.
- Production mode: `pnpm build`, then `pnpm exec playwright test --config playwright.prod.config.ts` — starts `next start -p 3100` instead of a dev server.
- Dashboard specs sign in through Clerk with the dedicated test user (`E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD`, dev-instance second factor `424242`). Missing credentials make the specs skip visibly, never pass silently.

### Verification Skills (`.agents/skills`)

Project-only skills an agent can invoke for honest proof:

- `full-verify` — runs the complete local gate in order: `pnpm test`, `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`, then the production E2E suite on :3100; refuses non-local databases and reports each command's exit code.
- `visual-verify` — Playwright screenshots at 1440 and 390 for every route, plus measured checks (one visible h1, no horizontal overflow, 44px phone targets, no sub-12px text, font families, no uppercase-tracked labels, no mono outside literal code).

---

## Deployment

### Current Production Status

- Live at [gitforprompts.vercel.app](https://gitforprompts.vercel.app) on Vercel, backed by Neon PostgreSQL (production branch).
- Deployed with `npx vercel --prod`; a `git push` alone does not create a deployment.
- Clerk is currently on the **development instance**. Clerk production requires a custom domain you own (a `*.vercel.app` URL cannot hold the required DNS records), so the live-keys swap is deferred until then. To finish later: `clerk deploy --domain <domain>` → add the printed DNS records → set the live `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` in the Vercel production environment → `npx vercel --prod`.

### Vercel (Production Cloud Platform)

1. Connect your repository to Vercel.
2. In Project Settings, set Build Command to `pnpm build`.
3. Add the required environment variables:
   - `DATABASE_URL`: Neon pooled PostgreSQL connection string (`-pooler` host).
   - `DATABASE_URL_UNPOOLED`: Neon direct connection string, used by Drizzle Kit for migrations.
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` & `CLERK_SECRET_KEY`: Clerk keys (live keys once a custom domain exists).
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Upstash Redis instance.
   - `CRON_SECRET`: authenticates the scheduled regression-test cron.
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
