# Git for Prompts v1 — Product Requirements

## What this is
A version control and evaluation tool for single-turn AI prompts across a local-first CLI (`gitforprompts`) and a Clerk + PostgreSQL web studio. Every edit snapshots prompt text and model settings together, repeats test cases to surface variance, compares versions with paired bootstrap confidence intervals, checks judge quality on labelled outputs, and bisects regressions.

---

## Six Kept Domains

### 1. Versioning with word-level diff
Immutable numbered prompt snapshots (`versions`) paired with word-level and field-by-field diffs.
- **Inputs:** system prompt, user template, detected `{{variables}}`, model settings (`provider`, `model`, `temperature`, `topP`, `maxTokens`), tools, response format, and commit message.
- **Outputs:** append-only snapshot row and side-by-side/word-level diff (`@gfp/core` `diffBundles`, `diffVersions`, `diffWords`).

### 2. Evaluation runs & statistical comparison
Repeat-N execution and paired bootstrap A/B comparison across `dev` and `held_out` test splits.
- **Repeat-N & error isolation:** Executes each case `N` times with a separate judge model. Timeouts, `429` rate limits, malformed judge JSON, Zod failures, and mismatched model identities are logged as `error` and excluded from pass rates; `>10%` errors mark a run or comparison `UNRELIABLE`.
- **Paired bootstrap compare:** 2,000 case-level resamples (`95%` CI) returning `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`, enforcing a coverage floor of at least 10 paired cases and 90% of selected cases.
- **Held-out split policy (warn + log):** Cases default to `dev`; `split` assigns 50/50 `dev` / `held_out`. Running `held_out` logs an entry in `held_out_runs`, and repeated held-out evaluations surface a caution banner in the studio and CLI.

### 3. Judge quality on labelled outputs
Measures judge calibration against blind-labelled saved outputs (`pass` / `fail` / `skip`).
- **Metrics:** Raw agreement, Cohen's kappa (`κ`, flagging weak judges below `0.40` with `weak_judge_warning`), and order-swap flip rate (`evaluateJudgeCalibrationItem` in normal and swapped order).

### 4. Debugging & bisect
Binary-search regression bisect (`bisect`) over `dev` version history.
- Pairs each step with a bootstrap comparison and word-level diff, and stops cleanly when a comparison returns `CAN'T TELL` or `UNRELIABLE`.

### 5. Cost & latency tracking
Execution and judge token counts (`tokensIn`, `tokensOut`) plus elapsed duration (`durationMs`) are recorded per attempt and summed across runs, compares, bisect steps, and judge checks.

### 6. Grocer router proof (`studies/grocer`)
40-case, 10-version (`v1`–`v10`, `v9` planted regression) grocery capability router benchmark split 50/50 (`20 dev` / `20 held_out`, `--seed 42`).

---

## Surfaces & Storage
- **Local-first CLI (`packages/cli`):** Stores versions, test cases, attempts, and labelled outputs in `.gitforprompts/bundles.db` via WebAssembly SQLite (`sql.js`) with a single-writer project lock.
- **Web Studio (`src/`):** Next.js 16 App Router workspace backed by PostgreSQL + Drizzle ORM, Clerk auth, Monaco editor, and streaming NDJSON eval endpoints (`/api/evals/run`, `/api/evals/compare`, `/api/evals/judge-check`, `/api/evals/bisect`) guarded by per-prompt `evaluation_leases`.

---

## Study Status & Phases
- **Phase 1 (Complete):** Core versioning, repeat-N, bootstrap compare, judge calibration on labelled outputs, regression bisect, cost/latency tracking, and initial recorded Grocer runs (`v1`, `v8`, `v9`, `bisect v1..v9`, `v8` held-out, 20 blind-labelled outputs, and 10-case smoke check in [docs/f8-study.md](docs/f8-study.md)).
- **Phase 2 (Next):** Complete the full 40-case / 10-version (`v1`–`v10`) Grocer evaluation sweep, run a paired held-out comparison, and collect 40 self-labelled outputs for final judge calibration.

## Excluded Scope
- Hosted REST API, API key management, and CLI cloud sync.
- Plain repeat flip check in judge calibration.
- Secondary complaint-triage benchmark.
