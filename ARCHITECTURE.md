# ARCHITECTURE.md — Technical Blueprint (v1)

_Load on demand when changing database schema, security boundaries, or core architecture._

## 1. Overview
A **local-first prompt version control and evaluation studio** that snapshots full prompt bundles (`systemPrompt`, `userTemplate`, `modelConfig`, `tools`, `responseFormat`) and proves whether edits helped:

- **Local-first CLI:** `npx gitforprompts init` stores snapshots and eval attempts locally in WebAssembly SQLite (`.gitforprompts/bundles.db`).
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
│           ├── db/                  # sqlite.ts (StorageAdapter), mappers.ts, migrations.ts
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
│   └── lib/                         # actions/, ai-provider.ts, api-auth.ts, auth.ts, db-storage.ts, eval-server.ts, rate-limit.ts, validations.ts
├── docs/                            # api-security-matrix.md, threat-model.md
├── studies/                         # F8 prompt datasets & version bundles (grocer/, cfpb/)
└── .agents/skills/                  # full-verify, visual-verify
```

## 3. Data & Storage Contract
Postgres (`src/db/schema.ts`) and local SQLite (`packages/cli/src/db/migrations.ts`) share the same 8 evaluation/versioning tables (plus `api_keys` in Postgres only):

- **`prompts`**: `id`, `name`, `description`, `owner_id` (Postgres) / `cloud_prompt_id` (SQLite), `current_version_id`, timestamps.
- **`versions`**: Immutable snapshots (`version_number`, `content`, `bundle` JSONB/JSON, `commit_message`, `variables`). Circular FK with `prompts.current_version_id` (`onDelete: 'set null'`).
- **`test_cases`**: `prompt_id`, `name`, `input_text`, `expected_criteria`, `split` (`'dev' | 'held_out'`, default `'dev'`).
- **`attempts`**: Append-only repeat-N runs (`status`: `'pass' | 'fail' | 'error'`, `actual_output`, `judge_reason`, `error_message`, models, token counts, durations).
- **`human_labels`**: One human label (`'pass' | 'fail' | 'skip'`) per `attempt_id`.
- **`judge_checks`**: Calibration reports (`judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, `repeat_flip_rate`, tokens, duration).
- **`compare_reports`**: Paired bootstrap verdicts (`BETTER | WORSE | CANT_TELL | UNRELIABLE`, `gap_points`, `ci_low`, `ci_high`, error rates, `weak_judge_warning`).
- **`held_out_runs`**: Audit log of every `held_out` evaluation run.
- **`evaluation_leases`** *(Postgres)*: One lease per prompt across Run, Compare, Judge Check, and Bisect. A token identifies the owner and an expiry permits recovery after a worker exits.
- **`api_keys`** *(Postgres)*: `gfp_live_*` keys stored strictly as SHA-256 `key_lookup_hash` with `scopes[]`, `revoked_at`, `expires_at`, and 10-minute throttled `last_used_at`.

## 4. Core Seams & Invariants
1. **`insertNextVersion`**: Acquires `pg_advisory_xact_lock(promptId)` inside a transaction, extracts `{{variables}}`, inserts the next `versionNumber`, and updates `prompts.currentVersionId`.
2. **`authenticateApiKey`**: Constant-time SHA-256 lookup (`keyLookupHash`), verifies scope/revocation/expiry, throttles `lastUsedAt` writes.
3. **`@gfp/core` engine**: `validateBundle`, `diffBundles`/`diffVersions`/`diffWords`, `extractBundleVariables`/`interpolateBundle`, `runEvaluation`, `compareVersions`, `splitTestCases`, `computeJudgeAgreement`, `computeFlipRate`, `bisectVersions`.
4. **`StorageAdapter`**: Implemented by `DbStorageAdapter` (`src/lib/db-storage.ts`, owner-scoped) and SQLite adapter (`packages/cli/src/db/sqlite.ts`).
5. **Sync protocol**: `push` reads local SQLite versions and calls `POST /api/v1/prompts/:id/versions`; `pull` calls `GET /api/v1/prompts/:id/latest` and writes to local SQLite.
6. **Evaluation concurrency**. Web routes claim a prompt lease before planning attempts. The owner renews the lease before provider calls and checks the token while saving results. SQLite commands that write acquire a project lock before reading their snapshot and publish changes by replacing the complete file.

## 5. Key Architecture Decisions
| Decision | Why |
|---|---|
| Drizzle ORM + `pg_advisory_xact_lock` | Lightweight parameterized queries with race-free sequential version numbering |
| Clerk auth (`ClerkProvider` at root layout) | Development instance for portfolio demo; root provider keeps landing navbar auth-aware |
| Immutable `versions` + single JSONB `bundle` | Auditable Git-style history without schema churn when bundle fields evolve |
| `@gfp/core` + `sql.js` (Wasm SQLite) | Zero-dependency shared eval/stats engine; CLI runs identically without native builds |
| Fixed Groq / OpenRouter / Ollama endpoints | Outbound prompt execution stays firewalled without arbitrary user base-URL overrides |
| Non-mocked Postgres integration tests | `vitest.config.ts` and Playwright configs enforce local Docker PostgreSQL and refuse Neon |
