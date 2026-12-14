# Technical architecture (v1)

Load this document when changing the database schema, security boundaries, or `@gfp/core` modules.

## 1. Overview
Git for Prompts is a local-first prompt version control and evaluation studio. Every version stores a `PromptBundle` (`systemPrompt`, `userTemplate`, `modelConfig`, and `responseFormat`) as an immutable snapshot and evaluates edits using stored attempt rows.

- The local CLI persists snapshots and evaluation runs in WebAssembly SQLite (`.gitforprompts/bundles.db`). See [the CLI guide](packages/cli/README.md).
- The web studio persists workspaces in PostgreSQL behind Clerk authentication.
- The shared engine runs repeat-N evaluations, error isolation, 2,000-resample paired bootstrap comparisons, Cohen's kappa judge calibration with order-swap checks, a 50/50 `dev` and `held_out` split guard (warn and log), and binary-search regression bisect.

## 2. Monorepo structure
```text
git-for-prompts/
├── packages/
│   ├── core/                        # @gfp/core pure TypeScript engine (zero DB or framework deps)
│   │   └── src/                     # ai-config, bisect, bundle, diff, eval, import, provider-client, stats, storage, variables
│   └── cli/                         # gitforprompts CLI using local sql.js SQLite and commander
│       └── src/
│           ├── commands/            # init, add, list, history, diff, test-add, test-import, split, run, compare, label, judge-check, bisect
│           ├── db/                  # SQLite queries, migrations, and project writer locks
│           └── config.ts, eval-helpers.ts, providers.ts
├── src/                             # Next.js 16.3.1 studio app
│   ├── app/
│   │   ├── (auth)/                  # sign-in, sign-up (Clerk prebuilt auth)
│   │   ├── (dashboard)/dashboard/   # prompt list, new, prompts/[id] (overview, edit, diff, tests, compare, judge-check, bisect)
│   │   ├── (landing)/page.tsx       # landing page and inert HeroEvalPreview
│   │   └── api/evals/               # NDJSON streams: run, compare, judge-check, bisect
│   ├── components/                  # auth/, domain/ (dashboard, prompts, diff, evals), layout/, ui/, website/
│   ├── db/                          # Drizzle schema (schema.ts), queries (queries.ts), and migrations
│   └── lib/                         # actions/, auth, eval routes, leases, providers, eval rate limiting
├── docs/                            # API security matrix, threat model, and Grocer study report
├── studies/                         # Grocer prompt dataset and version bundles (grocer/)
└── .agents/skills/                  # full-verify, visual-verify
```

## 3. Data and storage contract
PostgreSQL (`src/db/schema.ts`) and local SQLite (`packages/cli/src/db/migrations.ts`) share eight tables. PostgreSQL also stores `evaluation_leases`.

- `prompts` stores `id`, `name`, `description`, `owner_id` (PostgreSQL), `current_version_id`, and timestamps.
- `versions` stores immutable snapshots (`version_number`, `bundle` JSONB/JSON, `commit_message`, `created_by`). Saving a version updates `prompts.current_version_id` in the same transaction.
- `test_cases` stores `prompt_id`, `name`, `input_text`, `expected_criteria`, and `split` (`dev` or `held_out`).
- `attempts` stores append-only repeat runs (`status`: `pass`, `fail`, or `error`, `actual_output`, `judge_reason`, `error_message`, model identities, token counts, and durations).
- `human_labels` stores one `pass` or `fail` label per `attempt_id` for labelled outputs. Reviewers can skip an output without writing a row.
- `judge_checks` stores calibration reports (`judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, tokens, and duration).
- `compare_reports` stores paired bootstrap verdicts (`BETTER`, `WORSE`, `CANT_TELL`, or `UNRELIABLE`, `gap_points`, `ci_low`, `ci_high`, error rates, and `weak_judge_warning`).
- `held_out_runs` logs held-out evaluation runs so repeated checks display a caution banner.
- `evaluation_leases` (PostgreSQL) enforces one active evaluation per prompt across Run, Compare, Judge Check, and Bisect using an owner token and expiry timestamp.

## 4. Core seams and invariants
1. `createVersionRecord` (`src/db/queries.ts`) acquires a transaction-scoped advisory lock (`pg_advisory_xact_lock`) keyed by the prompt ID, inserts the next immutable `PromptBundle` version, and updates `prompts.current_version_id` atomically.
2. `@gfp/core` provides `validateBundle`, `wrapTextAsBundle`, `diffBundles`, `diffWords`, `extractBundleVariables`, `interpolateBundle`, `planAttemptBackfill`, `executeAttemptBackfill`, `compareVersions`, `splitTestCases`, `computeJudgeAgreement`, `computeFlipRate`, and `bisectVersions`.
3. Web routes and server actions query Drizzle directly through `src/db/queries.ts` scoped by Clerk `ownerId`. The CLI persists locally through `SqliteStorageAdapter` (`packages/cli/src/db/sqlite.ts`). Schema changes are pushed with `pnpm db:push`, with manual SQL files `0002_drop_api_keys.sql` and `0003_simplify_schema.sql` kept for reference.
4. Evaluation concurrency validates inputs and model settings before claiming a prompt lease. The active handler renews the lease before provider requests and fences writes against the lease token. SQLite write commands take a file lock before reading the database and replace the complete snapshot atomically.

## 5. Key architecture decisions
| Decision | Why |
|---|---|
| Drizzle ORM and `pg_advisory_xact_lock` | Parameterized queries with race-free version numbering |
| Clerk prebuilt auth (`ClerkProvider` at root layout) | Development instance for portfolio demo with root navbar session awareness |
| Immutable `versions` with required `bundle` JSONB | Single canonical format without legacy text fallback |
| `@gfp/core` and `sql.js` WebAssembly SQLite | Shared eval and statistics engine with zero native build dependencies |
| Fixed Groq/OpenRouter URLs and `OLLAMA_BASE_URL` | Prevents outbound SSRF while allowing local Ollama models |
| Local PostgreSQL integration tests | Vitest and Playwright guards reject hosted Neon or non-local DB hosts |
