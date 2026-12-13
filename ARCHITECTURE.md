# ARCHITECTURE.md — Technical Blueprint (v1)

_Load on demand when changing database schema, security boundaries, or core architecture._

## 1. Overview
A **local-first prompt version control and evaluation studio** that snapshots full prompt bundles (`systemPrompt`, `userTemplate`, `modelConfig`, `tools`, `responseFormat`) and compares edits using saved evaluation results.

- **Local-first CLI** uses WebAssembly SQLite (`.gitforprompts/bundles.db`) to store snapshots and evaluation attempts. [Build and run the CLI](packages/cli/README.md)
- **Cloud sync (optional):** `gitforprompts push` / `gitforprompts pull` syncs immutable prompt versions to PostgreSQL with API key auth.
- **Evaluation loop:** Repeat-N runs, error isolation, paired bootstrap A/B comparison, Cohen's Kappa judge check + flip tests, 50/50 `dev` / `held_out` split guard, and binary-search regression bisect.

## 2. Monorepo Structure
```text
git-for-prompts/
├── packages/
│   ├── core/                        # @gfp/core — pure TS domain engine (zero DB/framework deps)
│   │   └── src/                     # ai-config, bisect, bundle, diff, eval, import, provider-client, stats, storage, variables
│   └── cli/                         # gitforprompts CLI — local SQLite (sql.js) + commander commands
│       └── src/
│           ├── commands/            # init, add, list, history, diff, test-add, test-import, split, run, compare, label, judge-check, bisect, auth, push, pull
│           ├── db/                  # SQLite storage, migrations, and project writer locks
│           └── config.ts, providers.ts
├── src/                             # Next.js 16.3.1 studio app
│   ├── app/
│   │   ├── (auth)/                  # sign-in, sign-up
│   │   ├── (dashboard)/dashboard/   # prompt list, new, api-keys, prompts/[id] (overview, edit, diff, tests, compare, judge-check, bisect)
│   │   ├── (landing)/page.tsx       # landing page + inert HeroEvalPreview
│   │   └── api/
│   │       ├── evals/               # NDJSON streams: run, compare, judge-check, bisect
│   │       ├── status/route.ts      # health check
│   │       └── v1/prompts/          # REST endpoints: list/create, [id]/latest, [id]/versions
│   ├── components/                  # auth/, domain/ (dashboard, prompts, diff, evals, api-keys), layout/, ui/, website/
│   ├── db/                          # Drizzle schema (schema.ts) & migrations
│   └── lib/                         # actions/, auth, database storage, eval routes, leases, providers, rate limiting
├── docs/                            # API security matrix, threat model, and F8 study report
├── studies/                         # F8 prompt datasets & version bundles (grocer/, cfpb/)
└── .agents/skills/                  # full-verify, visual-verify
```

## 3. Data & Storage Contract
Postgres (`src/db/schema.ts`) and local SQLite (`packages/cli/src/db/migrations.ts`) share eight evaluation and versioning tables. Postgres also stores evaluation leases and API keys.

- **`prompts`**: `id`, `name`, `description`, `owner_id` (Postgres) / `cloud_prompt_id` (SQLite), `current_version_id`, timestamps.
- **`versions`**: Immutable snapshots (`version_number`, `content`, `bundle` JSONB/JSON, `commit_message`, `variables`). The app updates `prompts.current_version_id` when it saves a new version.
- **`test_cases`**: `prompt_id`, `name`, `input_text`, `expected_criteria`, `split` (`'dev' | 'held_out'`, default `'dev'`).
- **`attempts`**: Append-only repeat-N runs (`status`: `'pass' | 'fail' | 'error'`, `actual_output`, `judge_reason`, `error_message`, models, token counts, durations).
- **`human_labels`**: One saved pass or fail label per `attempt_id`. The review workflow can skip an answer without assigning either label.
- **`judge_checks`**: Calibration reports (`judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, `repeat_flip_rate`, tokens, duration).
- **`compare_reports`**: Paired bootstrap verdicts (`BETTER | WORSE | CANT_TELL | UNRELIABLE`, `gap_points`, `ci_low`, `ci_high`, error rates, `weak_judge_warning`).
- **`held_out_runs`**: Records held-out evaluation activity and supports the warning about reusing a split.
- **`evaluation_leases`** *(Postgres)*: One lease per prompt across Run, Compare, Judge Check, and Bisect. A token identifies the owner and an expiry permits recovery after a worker exits.
- **`api_keys`** *(Postgres)*: `gfp_live_*` keys stored strictly as SHA-256 `key_lookup_hash` with `scopes[]`, `revoked_at`, `expires_at`, and 10-minute throttled `last_used_at`.

## 4. Core Seams & Invariants
1. **`insertNextVersion`** takes a transaction-scoped advisory lock keyed by the prompt ID hash, extracts `{{variables}}`, inserts the next version, and updates the prompt's current version in the same transaction.
2. **`authenticateApiKey`** hashes the bearer key with SHA-256, looks up the digest by indexed equality, checks scopes, revocation and expiry, and throttles `lastUsedAt` writes.
3. **`@gfp/core` engine**: `validateBundle`, `diffBundles`/`diffVersions`/`diffWords`, `extractBundleVariables`/`interpolateBundle`, `runEvaluation`, `compareVersions`, `splitTestCases`, `computeJudgeAgreement`, `computeFlipRate`, `bisectVersions`.
4. **`StorageAdapter`** is implemented by the owner-scoped `PostgresStorageAdapter` (`src/lib/db-storage.ts`) and the SQLite adapter (`packages/cli/src/db/sqlite.ts`).
5. **Sync** transfers the latest version. `push` reads the latest local snapshot and calls `POST /api/v1/prompts/:id/versions`. `pull` calls `GET /api/v1/prompts/:id/latest` and saves the snapshot to SQLite.
6. **Evaluation concurrency**. Web routes claim a prompt lease before planning attempts. The owner renews the lease before provider calls and checks the token while saving results. SQLite commands that write acquire a project lock before reading their snapshot and publish changes by replacing the complete file.

## 5. Key Architecture Decisions
| Decision | Why |
|---|---|
| Drizzle ORM + `pg_advisory_xact_lock` | Lightweight parameterized queries with race-free sequential version numbering |
| Clerk auth (`ClerkProvider` at root layout) | Development instance for portfolio demo; root provider keeps landing navbar auth-aware |
| Immutable `versions` + single JSONB `bundle` | Auditable Git-style history without schema churn when bundle fields evolve |
| `@gfp/core` + `sql.js` (Wasm SQLite) | Zero-dependency shared eval/stats engine; CLI runs identically without native builds |
| Fixed Groq and OpenRouter endpoints, operator-configured Ollama endpoint | Evaluation requests choose a supported provider and model. The process owner controls the Ollama address through `OLLAMA_BASE_URL`. |
| Real local PostgreSQL integration tests | Vitest and Playwright validate that the database URL uses a loopback host. |
