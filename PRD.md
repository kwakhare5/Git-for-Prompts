# Git for Prompts v1 product requirements

Git for Prompts is a version control and evaluation tool for single-turn AI prompts. It runs as a local-first CLI (`gitforprompts`) and a Clerk-authenticated Next.js + PostgreSQL web studio. Every edit snapshots prompt text, model parameters, and output format together, repeats test cases to expose variance, compares versions with bootstrap confidence intervals, checks judge quality against labelled outputs, and bisects regressions.

## Six core domains

### 1. Versioning with word-level diff
Every save creates an immutable numbered snapshot (`versions`) paired with field-by-field and word-level diffs.
- Inputs include system prompt, user template, model settings (`provider`, `model`, `temperature`, `topP`, `maxTokens`), response format (`text`, `json_object`, `json_schema`), and an optional commit message.
- Outputs are an append-only `versions` row and a diff produced by `diffBundles` and `diffWords` in `@gfp/core`.

### 2. Evaluation runs and statistical comparison
Test suites are split into `dev` and `held_out` sets, evaluated with repeat runs, and compared with paired bootstrap resampling.
- Repeat-N runs execute each case `N` times and grade answers with a separate judge model. Timeouts, HTTP `429` limits, malformed judge JSON, Zod validation failures, and unexpected model names are stored as `error` and excluded from pass rates. Runs above 10% errors are marked `UNRELIABLE`.
- Paired bootstrap comparisons run 2,000 case-level resamples (`95%` confidence interval) and return `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`. A decisive verdict requires at least 10 paired cases and 90% coverage of selected cases.
- New test cases start in `dev`. Running `split` assigns half to `held_out`, and running a `held_out` check writes an entry to `held_out_runs` and triggers a caution banner on repeat runs.

### 3. Judge quality on labelled outputs
Judges are calibrated against blind-labelled saved outputs (`pass`, `fail`, or `skip`).
- `judge-check` grades each labelled output in normal and swapped criteria/output order (`evaluateJudgeCalibrationItem`).
- Reports record raw agreement, Cohen's kappa (flagging judges below `0.40` with `weak_judge_warning`), and order-swap flip rate.

### 4. Debugging and bisect
`bisect` runs binary search over `dev` version history using paired bootstrap comparisons.
- It stops when a step returns `CAN'T TELL` or `UNRELIABLE` and prints the word-level diff of the culprit edit when a regression is isolated.

### 5. Cost and latency tracking
Execution and judge token counts (`tokensIn`, `tokensOut`) plus elapsed duration (`durationMs`) are stored on every attempt and summed across evaluation runs, version comparisons, bisect steps, and judge checks.

### 6. Grocer router case study (`studies/grocer`)
One end-to-end case study on a grocery capability router prompt with 100 cases (expanded from the initial 40-case split to 50 `dev` and 50 `held_out` with `--seed 42`) and 10 real prompt commits (`v1` through `v10`, with a planted regression in `v9`).

## Surfaces and storage

- The local CLI (`packages/cli`) stores prompts, versions, test cases, attempts, and labelled outputs in `.gitforprompts/bundles.db` using `sql.js` SQLite and a single-writer project lock.
- The web studio (`src/`) uses Next.js 16 App Router, PostgreSQL with Drizzle ORM (`src/db/queries.ts`), Clerk authentication, Monaco Editor, and streaming NDJSON routes (`/api/evals/run`, `/api/evals/compare`, `/api/evals/judge-check`, `/api/evals/bisect`) guarded by per-prompt `evaluation_leases`.

## Study status and phases

- Phase 1 (complete): Core versioning, repeat-N runs, bootstrap compare, judge calibration on labelled outputs, regression bisect, cost and latency tracking, and initial recorded Grocer runs (`v1`, `v8`, `v9`, `bisect v1..v9`, `v8` held-out, 20 blind-labelled outputs, and 10-case smoke check in [docs/f8-study.md](docs/f8-study.md)).
- Phase 2 (in progress): Run `v1`, `v8`, `v9`, `v10`, and `bisect 1 10` on the expanded 100-case dataset (`50 dev` / `50 held_out`), calibrate against 40 blind self-labelled outputs, run paired `held_out` comparisons (`v1->v8`, `v8->v9`), and sync landing-page metrics ([docs/f8-study.md](docs/f8-study.md)).

## Excluded scope

- Hosted REST API, API keys, and CLI cloud sync.
- Plain-repeat judge flip checks.
- Secondary complaint-triage benchmark.
