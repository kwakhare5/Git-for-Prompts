# ARCHITECTURE.md — Technical Blueprint (v1)

_Load on demand when changing database schema, security boundaries, or core architecture._

## 1. Overview
A **local-first prompt version control and evaluation studio** that snapshots full prompt bundles (`systemPrompt`, `userTemplate`, `modelConfig`, `tools`, `responseFormat`) and compares edits using saved evaluation results.

- **Local-first CLI** uses WebAssembly SQLite (`.gitforprompts/bundles.db`) to store snapshots and evaluation attempts. [Build and run the CLI](packages/cli/README.md)
- **Web studio** stores workspaces in PostgreSQL behind Clerk authentication.
- **Evaluation loop:** Repeat-N runs, error isolation, paired bootstrap A/B comparison, Cohen's Kappa judge check + order-swap flip test, 50/50 `dev` / `held_out` split guard (warn + log), and binary-search regression bisect.

## 2. Monorepo Structure
```text
git-for-prompts/
├── packages/
│   ├── core/                        # @gfp/core — pure TS domain engine (zero DB/framework deps)
│   │   └── src/                     # ai-config, bisect, bundle, diff, eval, import, provider-client, stats, storage, variables
│   └── cli/                         # gitforprompts CLI — local SQLite (sql.js) + commander commands
│       └── src/
│           ├── commands/            # init, add, list, history, diff, test-add, test-import, split, run, compare, label, judge-check, bisect
│           ├── db/                  # SQLite storage, migrations, and project writer locks
│           └── config.ts, providers.ts
├── src/                             # Next.js 16.3.1 studio app
│   ├── app/
│   │   ├── (auth)/                  # sign-in, sign-up
│   │   ├── (dashboard)/dashboard/   # prompt list, new, prompts/[id] (overview, edit, diff, tests, compare, judge-check, bisect)
│   │   ├── (landing)/page.tsx       # landing page + inert HeroEvalPreview
│   │   └── api/
│   │       ├── evals/               # NDJSON streams: run, compare, judge-check, bisect
│   │       └── status/route.ts      # health check
│   ├── components/                  # auth/, domain/ (dashboard, prompts, diff, evals), layout/, ui/, website/
│   ├── db/                          # Drizzle schema (schema.ts) & migrations
│   └── lib/                         # actions/, auth, database storage, eval routes, leases, providers, rate limiting
├── docs/                            # API security matrix, threat model, and Grocer study report
├── studies/                         # Grocer prompt dataset & version bundles (grocer/)
└── .agents/skills/                  # full-verify, visual-verify
```

## 3. Data & Storage Contract
Postgres (`src/db/schema.ts`) and local SQLite (`packages/cli/src/db/migrations.ts`) share eight evaluation and versioning tables. Postgres also stores evaluation leases.

- **`prompts`**: `id`, `name`, `description`, `owner_id` (Postgres), `current_version_id`, timestamps.
- **`versions`**: Immutable snapshots (`version_number`, `content`, `bundle` JSONB/JSON, `commit_message`, `variables`). The app updates `prompts.current_version_id` when it saves a new version.
- **`test_cases`**: `prompt_id`, `name`, `input_text`, `expected_criteria`, `split` (`'dev' | 'held_out'`, default `'dev'`).
- **`attempts`**: Append-only repeat-N runs (`status`: `'pass' | 'fail' | 'error'`, `actual_output`, `judge_reason`, `error_message`, models, token counts, durations).
- **`human_labels`**: One saved pass or fail label per `attempt_id` for labelled outputs. The review workflow can skip an answer without assigning either label.
- **`judge_checks`**: Calibration reports (`judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, tokens, duration).
- **`compare_reports`**: Paired bootstrap verdicts (`BETTER | WORSE | CANT_TELL | UNRELIABLE`, `gap_points`, `ci_low`, `ci_high`, error rates, `weak_judge_warning`).
- **`held_out_runs`**: Records held-out evaluation activity and supports the warning about reusing a split.
- **`evaluation_leases`** *(Postgres)*: One lease per prompt across Run, Compare, Judge Check, and Bisect. A token identifies the owner and an expiry permits recovery after a worker exits.

## 4. Core Seams & Invariants
1. **`insertNextVersion`** takes a transaction-scoped advisory lock keyed by the prompt ID hash, extracts `{{variables}}`, inserts the next version, and updates the prompt's current version in the same transaction.
2. **`@gfp/core` engine**: `validateBundle`, `diffBundles`/`diffVersions`/`diffWords`, `extractBundleVariables`/`interpolateBundle`, `runEvaluation`, `compareVersions`, `splitTestCases`, `computeJudgeAgreement`, `computeFlipRate`, `bisectVersions`.
3. **`StorageAdapter`** is implemented by the owner-scoped `PostgresStorageAdapter` (`src/lib/db-storage.ts`) and the SQLite adapter (`packages/cli/src/db/sqlite.ts`).
4. **Evaluation concurrency**. Web routes claim a prompt lease before planning attempts. The owner renews the lease before provider calls and checks the token while saving results. SQLite commands that write acquire a project lock before reading their snapshot and publish changes by replacing the complete file.

## 5. Key Architecture Decisions
| Decision | Why |
|---|---|
| Drizzle ORM + `pg_advisory_xact_lock` | Lightweight parameterized queries with race-free sequential version numbering |
| Clerk auth (`ClerkProvider` at root layout) | Development instance for portfolio demo; root provider keeps landing navbar auth-aware |
| Immutable `versions` + single JSONB `bundle` | Auditable Git-style history without schema churn when bundle fields evolve |
| `@gfp/core` + `sql.js` (Wasm SQLite) | Zero-dependency shared eval/stats engine; CLI runs identically without native builds |
| Fixed Groq and OpenRouter endpoints, operator-configured Ollama endpoint | Evaluation requests choose a supported provider and model. The process owner controls the Ollama address through `OLLAMA_BASE_URL`. |
| Real local PostgreSQL integration tests | Vitest and Playwright validate that the database URL uses a loopback host. |
