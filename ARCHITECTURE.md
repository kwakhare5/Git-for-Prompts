# ARCHITECTURE.md — The Technical Blueprint (v2 Honest Evals)

_Load on demand when changing database schema, security boundaries, or core architecture._

## 1. PROJECT OVERVIEW & BUSINESS LOGIC

### The Core Problem
AI teams edit prompts by hand and guess whether an edit helped. When answers vary from run to run, a single pass proves nothing, and changing the *model*, *temperature*, *tools*, or *output schema* alongside the text makes regressions hard to trace.

### The Solution
A **local-first prompt version control and evaluation studio** that snapshots the entire prompt bundle and proves whether edits actually helped:

- **Full bundle versioning:** System prompt + user template + model config (provider, model, temperature, topP, maxTokens) + function/tool definitions + output schema — all versioned as an immutable snapshot.
- **Local-first CLI:** `npx gitforprompts init` → SQLite database on your laptop. Zero cloud dependency.
- **Cloud sync (optional):** `gitforprompts push` / `gitforprompts pull` with API key to sync bundles to the web studio.
- **Honest evaluation loop:** Repeat-N runs, error isolation, paired bootstrap A/B comparison, Cohen's Kappa judge check + flip tests, 50/50 dev/held-out split guard, and binary-search regression bisect.

## 2. SYSTEM ARCHITECTURE

### Monorepo Structure
```text
git-for-prompts/
├── packages/
│   ├── core/                        # @gfp/core — shared engine (pure TS, zero deps)
│   │   ├── src/
│   │   │   ├── ai-config.ts         # Central AI timeouts, default models, and system parameters
│   │   │   ├── bisect.ts            # Binary-search regression isolation & word diffs
│   │   │   ├── bundle.ts            # Bundle Zod schema, validation, type exports
│   │   │   ├── diff.ts              # Structural bundle diff engine (text + JSON)
│   │   │   ├── eval.ts              # Provider-agnostic repeat-N eval runner
│   │   │   ├── import.ts            # Bulk JSON/CSV test-case parser
│   │   │   ├── provider-client.ts   # OpenAI-compatible provider wrapper & fallback chains
│   │   │   ├── stats.ts             # Dev/held-out split, bootstrap compare, Cohen's Kappa, flip rates
│   │   │   ├── variables.ts         # {{var}} extraction + interpolation
│   │   │   ├── storage.ts           # Storage interface (implemented by adapters)
│   │   │   └── index.ts             # Public API barrel export
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── cli/                         # gitforprompts CLI — local-first prompt manager
│       ├── src/
│       │   ├── index.ts             # CLI entry point (commander.js)
│       │   ├── commands/            # init, add, list, history, diff, test-add, test-import, split, run, compare, label, judge-check, bisect, auth, push, pull
│       │   ├── db/
│       │   │   ├── sqlite.ts        # sql.js (Wasm SQLite) adapter (implements StorageAdapter)
│       │   │   ├── mappers.ts       # Row serialization and bundle mapper helpers
│       │   │   └── migrations.ts    # SQLite schema migrations
│       │   └── config.ts            # .gitforprompts/config.json reader/writer
│       ├── package.json
│       └── tsconfig.json
│
├── src/                             # Next.js 16.3.1 studio app
│   ├── app/
│   │   ├── (auth)/                  # Route group — auth pages (sign-in, sign-up)
│   │   ├── (dashboard)/             # Route group — protected app layout
│   │   │   ├── layout.tsx           # Collapsible sidebar + path header wrapper
│   │   │   ├── error.tsx            # Dashboard error boundary
│   │   │   ├── not-found.tsx        # Dashboard not-found boundary
│   │   │   └── dashboard/           # Workspace pages
│   │   │       ├── page.tsx         # Dashboard — prompt list & metrics
│   │   │       ├── new/page.tsx     # Create prompt repository
│   │   │       ├── api-keys/        # API key manager page
│   │   │       └── prompts/[id]/
│   │   │           ├── page.tsx     # Prompt overview + version history
│   │   │           ├── edit/        # Edit prompt bundle (Raw/Bundle Monaco editor)
│   │   │           ├── diff/        # Visual bundle diff comparison
│   │   │           ├── tests/       # Repeat-N evaluations & human labeling
│   │   │           ├── compare/     # Bootstrap A/B comparison & held-out audit log
│   │   │           ├── judge-check/ # Judge agreement (Kappa) & flip checks
│   │   │           └── bisect/      # Binary-search regression bisect
│   │   ├── (landing)/               # Marketing landing page
│   │   │   └── page.tsx             # Calm dark landing page + hero-eval-preview
│   │   ├── not-found.tsx            # 404 fallback page
│   │   └── api/
│   │       ├── evals/               # Streaming NDJSON endpoints: run, compare, judge-check, bisect
│   │       ├── status/route.ts      # Health check endpoint
│   │       └── v1/prompts/          # REST endpoints (GET list/lookup, POST create, GET latest, POST versions)
│   ├── components/                  # React components
│   │   ├── auth/                    # ClerkAuthPanel & LocalAuthFallback
│   │   ├── domain/                  # Feature domain components
│   │   │   ├── dashboard/           # prompt-repositories-list.tsx, dashboard-overview.tsx
│   │   │   ├── prompts/             # monaco-prompt-editor.tsx, prompt-editor.tsx, bundle-editor.tsx, version-history.tsx, prompt-detail-client.tsx
│   │   │   ├── diff/                # diff-viewer.tsx, diff-version-selector.tsx
│   │   │   ├── evals/               # tests-studio.tsx, compare-studio.tsx, judge-check-studio.tsx, bisect-studio.tsx, eval-ui.tsx, eval-charts.tsx
│   │   │   └── api-keys/            # api-keys-manager.tsx
│   │   ├── layout/                  # dashboard-sidebar.tsx (sidebar + shell + drawer), sidebar-user-button.tsx, top-header-bar.tsx
│   │   └── website/                 # Navbar.tsx, hero-eval-preview.tsx (inert dashboard preview), ui-tokens.tsx
│   ├── db/
│   │   ├── schema.ts                # Drizzle schema: v2 eval tables + BOLA indexes
│   │   ├── index.ts                 # Drizzle client instance
│   │   └── migrations/              # Drizzle migrations
│   └── lib/
│       ├── actions/                 # Server Actions: prompts.ts, versions.ts, test-cases.ts, labels.ts, api-keys.ts
│       ├── validations.ts           # Zod schemas for prompts, versions, tests, keys
│       ├── api-auth.ts              # Shared API key authentication (SHA-256)
│       ├── rate-limit.ts            # Upstash Redis token bucket + fail-closed protection
│       ├── db-storage.ts            # Postgres StorageAdapter implementation
│       ├── eval-server.ts           # Repeat-N backfill, cost/duration summary, server runner helpers
│       └── ai-provider.ts           # Fixed Groq + OpenRouter provider resolution
│
├── .agents/skills/                  # Project-only verification skills (full-verify, visual-verify)
├── docker-compose.yml               # Local PostgreSQL container configuration
├── playwright.config.ts             # E2E harness — dev server on :3100, local Postgres only
├── playwright.prod.config.ts        # E2E harness — next start on :3100 after pnpm build
└── vitest.config.ts                 # Hermetic Vitest test runner configuration (27 files, 277 tests)
```

### Data Flow

```text
┌─────────────────────────────────────────────────────────────────┐
│                        @gfp/core                                │
│  Bundle Schema (Zod) │ Diff Engine │ Eval Runner │ Variables     │
└────────────┬─────────────────────────────────┬──────────────────┘
             │                                 │
    ┌────────▼────────┐              ┌─────────▼──────────┐
    │   packages/cli   │                  │   Next.js Cloud     │
    │  (local-first)   │ gitforprompts push│  (hosted SaaS)     │
    │                  │ ───────────────► │                     │
    │  sql.js (Wasm)   │                  │  Drizzle + Postgres │
    │.gitforprompts/db │ ◄─────────────── │  Neon / Postgres    │
    │  User's API key  │ gitforprompts pull│ Clerk Auth         │
    └──────────────────┘                  └─────────────────────┘
```

## 3. DATABASE SCHEMA

### Table: `versions`
```typescript
export const versions = pgTable("versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  promptId: uuid("prompt_id").notNull().references(() => prompts.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  content: text("content").notNull(),                    // plain prompt text (always populated)
  bundle: jsonb("bundle").$type<PromptBundle | null>(),  // full bundle payload
  commitMessage: varchar("commit_message", { length: 500 }),
  variables: text("variables").array().default([]).notNull(),
  createdBy: varchar("created_by", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
```

### Bundle JSON Schema (stored in `bundle` column)
```typescript
// Defined in packages/core/src/bundle.ts
interface PromptBundle {
  systemPrompt: string | null;         // System message / instructions
  userTemplate: string;                // User prompt with {{variables}}
  modelConfig: {
    provider: string;                  // "openai" | "anthropic" | "groq" | etc.
    model: string;                     // "gpt-4o" | "claude-sonnet-4-20250514" | etc.
    temperature: number;               // 0.0 - 2.0
    topP?: number;                     // 0.0 - 1.0
    maxTokens?: number;                // Max output tokens
  };
  tools?: Array<{                      // Function/tool calling definitions
    name: string;
    description: string;
    parameters: Record<string, unknown>; // JSON Schema for tool parameters
  }>;
  responseFormat?: {                   // Structured output format
    type: "text" | "json_object" | "json_schema";
    schema?: Record<string, unknown>;  // JSON Schema for structured output
  };
}
```

### SQLite Schema (local CLI — mirrors Postgres)
```sql
-- packages/cli/src/db/migrations.ts
CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  current_version_id TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS versions (
  id TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content TEXT NOT NULL,
  bundle TEXT,                -- JSON string (parsed as PromptBundle)
  commit_message TEXT,
  variables TEXT DEFAULT '[]', -- JSON array of variable names
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(prompt_id, version_number)
);

CREATE TABLE IF NOT EXISTS test_cases (
  id TEXT PRIMARY KEY,
  prompt_id TEXT NOT NULL REFERENCES prompts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  input_text TEXT NOT NULL,
  expected_criteria TEXT NOT NULL,
  split TEXT DEFAULT 'dev' NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES versions(id) ON DELETE CASCADE,
  test_case_id TEXT NOT NULL REFERENCES test_cases(id) ON DELETE CASCADE,
  run_number INTEGER NOT NULL,
  status TEXT NOT NULL,
  actual_output TEXT,
  judge_reason TEXT,
  error_message TEXT,
  exec_model TEXT,
  judge_model TEXT,
  exec_tokens_in INTEGER,
  exec_tokens_out INTEGER,
  judge_tokens_in INTEGER,
  judge_tokens_out INTEGER,
  exec_duration_ms INTEGER,
  judge_duration_ms INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);
```

### Schema Invariants & Supporting Tables

1. **Circular Foreign Key Relationship**:
   - `prompts.currentVersionId` references `versions.id` with `onDelete: "set null"`.
   - `versions.promptId` references `prompts.id` with `onDelete: "cascade"`.
   - Initial prompt insertion creates the prompt row first, followed immediately by `versions` snapshot insertion and atomic pointer update within an advisory transaction.

2. **Table: `api_keys` (Zero Plaintext Storage)**:
   - `keyLookupHash`: `varchar(64)` with unique index — SHA-256 hash of the full secret key (`gfp_live_...`). Enables $O(1)$ constant-time lookup without exposing plaintext.
   - `keyPrefix`: `varchar(10)` — Plaintext prefix (`gfp_live_`) for UI identification.
   - `scopes`: `text[]` — Granular API scopes (`['prompts:read', 'prompts:write', 'versions:write']`).
   - `lastUsedAt`: `timestamp` — Throttled write invariant (updated at most once per 10-minute window per key to prevent write amplification).
   - `revokedAt`, `expiresAt`, `createdAt`: Soft-revocation and expiration timestamps.

3. **Evaluation & Audit Tables**:
   - `test_cases`: Prompt assertions tagged with `split` (`'dev'` | `'held_out'`).
   - `attempts`: Append-only repeat-N evaluation records (`pass` | `fail` | `error`) with per-attempt model & token counts.
   - `human_labels`, `judge_checks`, `compare_reports`, `held_out_runs`: Ground-truth labels, Cohen's Kappa / flip calibration metrics, bootstrap comparisons, and held-out audit entries.

## 4. DEEP MODULE ARCHITECTURE & SEAMS

### Core Deep Modules
1. **`insertNextVersion`** — Advisory lock transaction, centralized version creation.
2. **`authenticateApiKey`** — Bearer auth, SHA-256 lookup, single-call API key validation.
3. **`@gfp/core` (Bundle & Diff Engine):**
   - `validateBundle`, `diffBundles`, `diffVersions`, `diffWords`, `extractBundleVariables`, `interpolateBundle`
4. **`@gfp/core` (Repeat-N Eval, Statistics & Bisect):**
   - `runEvaluation(storage, bundle, version, testCases, provider, options)`
   - `compareVersions`, `splitTestCases`, `computeJudgeAgreement`, `computeFlipRate`, `bisectVersions`
5. **`@gfp/core` (Storage Interface):**
   - `StorageAdapter` implemented by `DbStorageAdapter` (`src/lib/db-storage.ts`) and SQLite adapter (`packages/cli/src/db/sqlite.ts`).

## 5. SYNC PROTOCOL (cloud ↔ local)

```text
gitforprompts push <prompt-name>
  1. Read local prompt + all versions from SQLite
  2. Authenticate via API key (gfp_live_* → SHA-256 lookup)
  3. POST /api/v1/prompts/:id/versions with bundle payload
  4. Server inserts via insertNextVersion (advisory lock)

gitforprompts pull <prompt-name>
  1. Authenticate via API key
  2. GET /api/v1/prompts/:id/latest (returns full bundle)
  3. Insert into local SQLite (auto-increment local version)
```

## 6. ADRs — Architecture Decision Records

| Date | Decision | Why |
|------|---------|-----|
| 2026-07 | Drizzle ORM over Prisma | Better raw SQL control, lighter weight |
| 2026-07 | Clerk for authentication | Simpler setup, built-in UI components |
| 2026-07 | Immutable versions table | Git-style history — safe, auditable, no data loss |
| 2026-07 | `pg_advisory_xact_lock` for versioning | Prevents concurrent saves from racing |
| 2026-07 | All version writes via `insertNextVersion` | Advisory lock + variable extraction in one place |
| 2026-12 | Removed public product/API-spec/webhook surfaces | Retired `/about`, `/developers`, `/openapi.json`, webhooks, cron, and public-repo UI filters to focus strictly on v2 eval workflows |
| 2026-08 | Bundle as single JSONB column | Cleaner diffs, simpler migrations, flexible schema evolution |
| 2026-08 | Dual-format support: `content` + `bundle` | Backwards compatibility and multi-modal template flexibility |
| 2026-08 | `@gfp/core` shared package | Pure TS engine shared by CLI (SQLite) and cloud (Postgres) |
| 2026-08 | `sql.js` (Wasm SQLite) for local | Zero native C++ compilation dependencies, runs identically on any OS |
| 2026-08 | User-provided API key for local evals | No key storage on our side. User controls their own provider. |
| 2026-08 | MIT license | Maximum adoption and community trust |
| 2026-09 | Speed Insights & Edge Caching | Removed RootLayout blocking auth, enabling sub-50ms TTFB static cache HIT |
| 2026-09 | Agentic Standards & MCP Discovery | Retired in 2026-12 v2 cleanup |
| 2026-09 | Developer Portal & OpenAPI 3.1 | Retired in 2026-12 v2 cleanup |
| 2026-10 | Module Decomposition & Ponytail Audit | Decomposed oversized files (>250 LOC) into focused single-responsibility modules |
| 2026-10 | Hermetic Zero-Mock Verification | 150/150 tests pass hermetically in CI without ambient external API keys |
| 2026-10 | Semantic Git History Curation | Curated 304 commits to 150 clean semantic commits matching engineering timeline |
| 2026-12 | Neon Postgres cutover | Supabase retired; pooled URL for app traffic, unpooled for Drizzle Kit; tests refuse hosted hosts |
| 2026-12 | ClerkProvider scoped to `(auth)` + `(dashboard)` layouts | Landing pages ship zero Clerk JS (170 KB vs 599 KB) |
| 2026-12 | Sans-only type system | Plus Jakarta Sans for all UI, Instrument Serif 400 for display headings, system mono only for literal code |
| 2026-12 | One dashboard list module + blue action palette | Table/grid/controls merged into `prompt-repositories-list.tsx` with sortable columns; blue marks actions, emerald/rose/amber mark states |
| 2026-12 | Inert hero replica | Landing hero renders the preview in `hero-eval-preview.tsx` as an `inert` image role |
| 2026-12 | Project-only verification skills | `.agents/skills/full-verify` + `visual-verify` encode the done-check and measured UI proof for agents |
| 2026-12 | v2 Honest Evals & Calm Dark SaaS UI | Removed legacy `webhooks`, `test_results`, `/about`, `cron`, `ssrf` surfaces; added repeat-N attempts, bootstrap compare, Cohen's Kappa judge check, held-out audit log, and binary-search regression bisect on `#09090b` / `#2563eb` palette |
