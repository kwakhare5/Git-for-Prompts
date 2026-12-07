FINAL PRD: GIT FOR PROMPTS v2 — HONEST EVALS & REGRESSION BISECTING
Version 2 (Finalized after design review), Dec 7 2026.

------------------------------------------------------------
1. THE PROBLEM AND WHO IT IS FOR
------------------------------------------------------------
You change an AI prompt to fix one bug. Now you cannot tell if the prompt got better overall or broke something else. Today most people try a few messages by hand and guess.

AI answers also change from run to run. So one run proves nothing. A test that passes once might fail the next time.

Who it is for:
- You, tuning the Grocer prompt (turns "2 kg onions and a litre of milk" into an order).
- Any developer who edits prompts and wants proof, not a feeling.

------------------------------------------------------------
2. GOAL AND ONE-LINE PITCH
------------------------------------------------------------
Goal: after this revamp, you can say "this prompt change helped, by this much, and here is how sure I am", and "this exact edit broke it" — in both the CLI and the web studio.

Pitch: "Version control, repeat-run evals, judge calibration, and regression bisecting for AI prompts — tells you whether an edit really helped or was just luck, finds the edit that broke things, checks that the AI judge can be trusted, and verifies fixes on data it never tuned on."

Honest positioning: this is a resume and learning project. It does not try to beat Langfuse or promptfoo. It puts a few known ideas together in one small, honest tool tied to prompt version history and measures them on a real app (Grocer). Never call any single part new (see Section 9).

------------------------------------------------------------
3. CLEAN-SLATE REVAMP: WHAT STAYS AND WHAT GETS DELETED
------------------------------------------------------------
This is a full clean-slate revamp of the evaluation layer and a deep cleanup of unused features. Nothing from the old eval schema or old test data needs to be preserved.

Deleted completely before writing new code:
- Old eval/test layer: `test_results` table, old `0000`–`0008` Postgres migrations (reset to a fresh schema), old `packages/core/src/eval.ts`, old `src/lib/test-runner.ts`, old `src/lib/ai.ts` eval logic, old `tests` and `compare` pages/components, starter sample bundle (`sample.ts`), and old eval tests.
- Non-PRD bloat: Webhooks (`/dashboard/webhooks`, `webhooks` table, SSRF/HMAC delivery), scheduled regression cron (`/api/cron/regression-tests`, `testSchedule`), `/api/markdown`, `/api/v1/openapi.json`, and old marketing copy on `/` and `/about` (replaced with a minimal entry page).

Kept as the clean foundation:
- Auth & user isolation: Clerk (`/sign-in`, `/sign-up`, `getAuthUserId()`), API keys (`api_keys`).
- Prompt versioning & diffs: `prompts` and `versions` tables, word-level diff (`packages/core/src/diff.ts`), Monaco editor, `DESIGN.md` dark visual tokens, and the dashboard layout shell.
- Existing non-eval CLI & sync APIs: `init`, `add`, `list`, `history`, `diff`, `auth`, `test-add`, `push`, `pull`, and `/api/v1/prompts*` (used by `push`/`pull`).
- Note on sync: `push` and `pull` stay version-only and are not expanded. CLI (SQLite) and Web UI (Postgres) run the full eval workflow independently using the shared `@gfp/core` engine plus JSON/CSV test-case import.

------------------------------------------------------------
4. FEATURES
------------------------------------------------------------
F0. Judge-error isolation (no fake failures)
- If the judge reply is unreadable/malformed JSON, fails Zod validation, or the AI call fails, the attempt is marked `error`, never `fail`.
- Errors are excluded from pass rates and shown explicitly (`"3 of 200 attempts errored"`).
- If more than 10% of attempts in a run or comparison error, the tool flags the result as unreliable and refuses to give a `BETTER`/`WORSE` verdict.

F1. Repeat runs & separate judge model
- Run every test case `N` times per version (default `5`, configurable).
- Store every attempt (`run_number` 1..N) — never overwrite previous attempts.
- Show per case (`"passed 4 of 5"`) and per version (overall pass rate).
- Execution model/provider and Judge model/provider are configured independently in `@gfp/core`, CLI (`--provider`, `--model`, `--judge-provider`, `--judge-model`, config), and Web (`EXECUTION_MODEL` / `EVALUATION_MODEL`). Defaults to same provider/model only if no separate judge is set.

F2. Honest verdict between two versions (`compare`)
- Input: Version A and Version B, same split (`dev` by default), same `N`.
- Method: Paired case-level bootstrap (2,000 resamples at 95% two-sided confidence). Each resample samples test cases with replacement and computes the difference in pass rates between B and A.
- Output verdict:
  - `BETTER`: entire 95% range is strictly above `0`.
  - `WORSE`: entire 95% range is strictly below `0`.
  - `CAN'T TELL`: 95% range crosses `0`, or zero-variance tie (e.g., identical scores on every case -> `+0 points, range 0 to 0`).
  - `UNRELIABLE`: more than 10% of attempts errored on either version.
- Reports score gap and 95% range (e.g. `"+8 points, range -2 to +17"`), error counts, and total tokens/time.
- CLI `compare` exits non-zero on `WORSE` (for future CI gating; no GitHub Action built in v1).
- Web `compare` tab displays the exact same verdict, range, errors, and cost.

F3. Judge check (`label` and `judge-check`)
- Human labeling: You hand-label ~40 saved model outputs as `pass` or `fail`.
  - CLI `label`: interactive terminal review (`p` pass / `f` fail / `s` skip / `q` quit and resume).
  - Web **Judge Check** tab: card-by-card pass/fail/skip click UI.
- Agreement check: Run the AI judge on those same labeled answers and report:
  - Raw agreement percentage.
  - Cohen's Kappa (`< 0.4` weak, `0.4–0.6` fair, `0.6–0.8` good, `> 0.8` very good).
- Consistency checks (2 extra runs per labeled answer):
  - **Order-swap run**: place `Evaluation criteria` *before* `Actual output` in the judge prompt and report flip rate vs. normal order.
  - **Plain repeat run**: re-run the normal judge prompt and report plain repeat flip rate.
- If the latest judge check has Kappa `< 0.4`, `compare` verdicts print/display a weak-judge warning banner.

F4. Find the bad edit (`bisect`)
- Input: known-good version `G` and bad version `B` on `dev`.
- Binary-searches versions between `G` and `B` using `F2` (`compare`) at each midpoint until it isolates the first version where quality dropped, then displays the word-level diff of that edit.
- Attempt reuse: by default reuses existing stored `dev` attempts if a version already has at least `N` runs (with `--fresh` / UI toggle to force fresh runs).
- Honest stops:
  - If any step returns `CAN'T TELL` or `>10%` errors, stop immediately and report where it stopped instead of guessing.
  - If no single adjacent transition explains the drop (gradual slide), report `"no single bad edit found"`.

F5. Dev and held-out split (`split`)
- Randomly splits test cases 50/50 into `dev` and `held-out` once and saves the assignment on `test_cases.split`.
- Any test cases added *after* running `split` default to `dev` so `held-out` remains frozen.
- All tuning, `compare`, and `bisect` use `dev` by default.
- `held-out` runs are recorded in `held_out_runs`. Running `held-out` more than once triggers a visible warning that the held-out set may be overfit/spoiled.

F6. Cost and time per attempt
- Record `tokens_in`, `tokens_out`, and `duration_ms` for both the execution call and the judge call on every attempt.
- If a provider omits token counts, store `null` and display `"unknown"` — never fabricate numbers.
- Sum tokens and total duration in every run, compare, bisect, and judge-check report.

F7. Small, capped auto-fix (`fix`) — PHASE 2 / OPTIONAL CUT LINE
- Built **only after** Steps 0–5 (`F0`–`F6` + `F8` Grocer baseline) pass end-to-end. Dropped first if behind schedule.
- Starts from a failing version on `dev` (e.g., the bad edit found by `bisect`).
- Step 1: AI reads failing `dev` cases + judge reasons and writes a plain-English failure diagnosis.
- Step 2: AI proposes 2 or 3 edited candidate prompts (never more).
- Step 3: Candidates are saved as normal immutable versions (`"auto-fix candidate 1"`, etc.). Current version is never overwritten automatically.
- Step 4: Each candidate is compared against the starting version on `dev` via `F2`. Only `BETTER` candidates qualify.
- Step 5: The single best `BETTER` candidate runs **once** on `held-out`, and the result is reported honestly (including `"no fix worked"`). User decides whether to promote it.

F8. Dual real-world study: Grocer + second open-world dataset (the write-up)
- Run the full honest loop on **two** real-world prompt tasks:
  1. **Grocer**: ~40 real Grocer test cases (plain `inputText` + `expectedCriteria`, via JSON/CSV import) and ~5–10 Grocer prompt versions (with at least 1 known or planted regression).
  2. **Second real-world internet case study**: a messy, real-world extraction/classification prompt dataset from an open-source repo or real-world corpus (not a famous memorized benchmark like MMLU/GSM8K) to test generalization beyond a single app.
- Run both studies on free-tier models (Groq, OpenRouter free models, or local Ollama).
- Publish a short write-up in the repo with real numbers across both apps: how many apparent wins were `CAN'T TELL`, judge Kappa + flip rates, whether `bisect` caught the bad edit, held-out confirmation, and explicit limits (~40 cases per app, one judge model).

------------------------------------------------------------
5. ARCHITECTURE & STORAGE (BOTH CLI + WEB)
------------------------------------------------------------
5a. Shared core (`@gfp/core`)
- Pure TypeScript engine with zero framework or DB dependencies:
  - Provider contract returning `{ text, tokensIn, tokensOut, durationMs, model }` (execution + judge separated).
  - Eval runner (`N` repeats, strict `pass` | `fail` | `error` parsing).
  - Paired case-level bootstrap `compare` (2,000 resamples, 95% CI, 10% error cutoff).
  - Cohen's Kappa + agreement + order-swap/repeat flip calculations.
  - Binary-search `bisect` state machine.
  - `StorageAdapter` interface updated for the clean schema (no `test_results`).
  - JSON/CSV test-case import parser.

5b. Database schema (clean reset — identical contract in Postgres & SQLite)
- `prompts` (clean: drop `test_schedule`, `last_scheduled_test_at`).
- `versions` (keep immutable history, `version_number`, `content`, `bundle`, `commit_message`, `variables`).
- `test_cases` (add `split`: `'dev' | 'held_out'`, default `'dev'`).
- `attempts` (replaces `test_results`):
  - `id`, `version_id`, `test_case_id`, `run_number` (1..N), `status` (`'pass' | 'fail' | 'error'`), `actual_output` (nullable on execution failure), `judge_reason`, `error_message`, `exec_model`, `judge_model`, `exec_tokens_in`, `exec_tokens_out`, `judge_tokens_in`, `judge_tokens_out`, `exec_duration_ms`, `judge_duration_ms`, `created_at`.
  - Indexed on `(version_id, test_case_id, run_number)`.
- `human_labels`:
  - `id`, `attempt_id` (unique per labeled attempt), `label` (`'pass' | 'fail'`), `created_at`.
- `judge_checks`:
  - `id`, `prompt_id`, `judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, `repeat_flip_rate`, `tokens_in`, `tokens_out`, `duration_ms`, `created_at`.
- `compare_reports`:
  - `id`, `prompt_id`, `version_a_id`, `version_b_id`, `split`, `runs_per_case`, `verdict` (`'BETTER' | 'WORSE' | 'CANT_TELL' | 'UNRELIABLE'`), `gap_points`, `ci_low`, `ci_high`, `error_rate_a`, `error_rate_b`, `total_tokens_in`, `total_tokens_out`, `total_duration_ms`, `weak_judge_warning`, `created_at`.
- `held_out_runs`:
  - `id`, `prompt_id`, `version_id`, `compare_report_id` (nullable), `created_at`.
- `auto_fix_runs` (Phase 2 / F7):
  - `id`, `prompt_id`, `base_version_id`, `diagnosis`, `candidate_version_ids`, `best_candidate_id`, `held_out_verdict`, `created_at`.

5c. CLI commands (`packages/cli`)
- Updated existing: `run <name> [-n 5] [--split dev|held-out] [--provider ...] [--model ...] [--judge-provider ...] [--judge-model ...]`.
- New commands:
  - `test-import <name> <file.json|csv>` — bulk import test cases.
  - `split <name>` — assign 50/50 `dev` / `held-out` split once.
  - `compare <name> <vA> <vB> [-n 5] [--split dev|held-out]` — outputs verdict, gap + CI, errors, cost; exits non-zero on `WORSE`.
  - `label <name> [version]` — interactive terminal labeling (`p`/`f`/`s`/`q`).
  - `judge-check <name>` — agreement, Kappa, order-swap & repeat flip rates.
  - `bisect <name> <goodV> <badV> [-n 5] [--fresh]` — isolates bad edit and prints word diff.
  - `fix <name> <version>` — (Phase 2 / F7) 1-round capped auto-fix.

5d. Web UI (`/dashboard/prompts/[id]/...`)
- Minimal clean `/` landing/entry page (no old marketing fluff).
- Studio tabs:
  - **Studio** (`/`), **Edit**, **Diff** (kept clean).
  - **Tests** (updated): JSON/CSV import, `dev`/`held-out` split badge + one-time split trigger, repeat-run launcher (`N`), per-case `X/N` pass + errors + judge reasons + tokens/time.
  - **Compare** (updated): Version A vs B, honest verdict badge (`BETTER` / `WORSE` / `CAN'T TELL` / `UNRELIABLE`), bootstrap range, weak-judge warning if Kappa < 0.4, error counts, total cost/time, and saved compare history.
  - **Judge Check** (new tab): card-by-card human labeling UI, agreement/Kappa/flip-rate report runner, and `held-out` run log.
  - **Bisect** (new tab): pick good & bad versions, run bisect, view step-by-step trace + word diff of culprit edit (plus Auto-fix section if F7 is built).
- Long-running execution: Web runs (`run`, `compare`, `judge-check`, `bisect`) execute via streaming/incremental routes so attempts save as they finish, live progress updates in the UI, and free-tier latency does not hit server-action timeouts or rate-limit walls.

------------------------------------------------------------
6. ORDER OF WORK
------------------------------------------------------------
Step 0: Deep cleanup & clean-slate reset
- Delete all old eval/test/compare code, old migrations, webhooks, cron jobs, starter bundle, and old marketing pages. Reset DB schema cleanly and verify the remaining foundation builds and passes tests.
Step 1: `F0` (judge-error fix) + `F1` (repeat runs) + `F6` (cost/time) in `@gfp/core` & schemas
- Provider token/timing layer, `attempts` schema (Postgres + SQLite), `N`-run eval engine, unit tests with fake models.
Step 2: CLI `test-import`, `run`, `split` (`F5`), and `compare` (`F2` bootstrap + exit code)
- Paired bootstrap engine + unit tests with deterministic fake models.
Step 3: CLI `label` + `judge-check` (`F3`) + `bisect` (`F4`)
- Kappa, order-swap/repeat flips, binary search + hand-verified test fixtures.
Step 4: Web Studio (`Tests`, `Compare`, `Judge Check`, `Bisect` tabs + streaming runner)
- Clean entry page, streaming API routes, interactive UI states, and Playwright/integration checks.
Step 5: `F8` Dual real-world study (Grocer + second internet dataset) & write-up
- Import ~40 Grocer cases + versions and ~40 cases from a messy real-world internet prompt dataset, hand-label ~40 answers, run the full honest loop on free tiers/Ollama, publish write-up & tidy README.
Step 6 (Optional Phase 2 / Cut Line): `F7` small capped auto-fix (`fix` CLI + Web trigger).

------------------------------------------------------------
7. HOW WE KNOW EACH PART WORKS
------------------------------------------------------------
- F0: Fake judge returning junk / invalid JSON / throwing produces `error`, never `fail`, is excluded from pass rate, and >10% errors returns `UNRELIABLE`.
- F1: Fake model with known pass/fail pattern over `N=5` stores 5 attempts per case and exact per-case/overall pass rates.
- F2: Self-comparison and identical ties return `CAN'T TELL`; clear regression (e.g. 90% vs 40%) returns `WORSE` (and CLI exits non-zero); 5-case set returns `CAN'T TELL` more often than 40-case set.
- F3: Hand-crafted label fixture matches manual agreement and Cohen's Kappa calculations; flip-prone fake judge triggers expected swap/repeat flip rates; Kappa `< 0.4` surfaces warning on `compare`.
- F4: 8-version fixture with planted regression at v5 identifies v5 and prints its diff; gradual-slide fixture reports `"no single bad edit found"`; `CAN'T TELL` or `>10%` error step halts cleanly.
- F5: Split persists deterministically; new cases added post-split default to `dev`; running `held-out` twice logs both and surfaces warning.
- F6: Report totals equal sum of attempt tokens/durations; missing provider usage displays `"unknown"`.
- F7 (if built): Fake-model test verifies 2–3 candidate versions saved normally, current version untouched, single `held-out` run on winner, and clean `"no fix worked"` handling.
- Overall: All unit, real-Postgres integration, lint, typecheck, build, and Web E2E checks pass with zero paid API keys.

------------------------------------------------------------
8. WHAT IT IS NOT
------------------------------------------------------------
- No agent or multi-step trajectory testing. Single-turn prompts only.
- No synthetic or AI-generated test cases. Real Grocer and real-world datasets only.
- No paid API keys. Free tiers (Groq, OpenRouter free models) or local Ollama only.
- No webhooks, scheduled regression cron jobs, GitHub Actions, or SaaS billing/marketing pitches.
- No `push`/`pull` sync expansion for test cases or attempt history.
- No endless auto-fix loop (one round, 2–3 candidates, optional Phase 2).
- No claim that it replaces `promptfoo`, `Langfuse`, or `Inspect`.

------------------------------------------------------------
9. RISKS, HONEST LIMITS AND PRIOR ART
------------------------------------------------------------
Prior art to credit in README and write-up (re-verify links before publishing):
- `promptbisect` / `prompt-bisect`: existing prompt bisect tools. Ours differs by pairing each bisect step with bootstrap verdict checks and word-level diffs inside a versioned prompt store.
- `Opik Agent Optimizer` (Comet): optimizes prompts, checks held-out data, saves new versions.
- `GEPA` ("Reflective Prompt Evolution Can Outperform Reinforcement Learning", Agrawal et al. 2025, arXiv 2507.19457; also in DSPy): basis for optional F7 reflective diagnosis. Ours is a tiny 1-round capped version.
- `evalproof` and `flowprompt`: small projects in a similar space. Re-read before publishing and note differences honestly.
- `promptfoo`, `Inspect`, and `Langfuse`: mature production eval/tracking tools ("if you need a production tool, use these").

What is yours to claim: putting the whole honest loop (repeat runs, bootstrap verdict, judge calibration, bisect, held-out confirmation) into one cohesive CLI + Web tool tied directly to prompt version history, and measuring it on a real app (Grocer).

Key risks:
1. Small dataset (~20 dev / ~20 held-out) produces wide CIs and frequent `CAN'T TELL` verdicts (which is statistically honest).
2. Free-tier rate limits (`versions × cases × N × 2` LLM calls); lower `N` if needed and document it.
3. Judge quality (`Kappa < 0.4` weakens conclusions; report honestly).
4. Gradual regressions won't isolate to one commit in `bisect`.
5. Spoiling `held-out` by peeking more than once (tracked by `held_out_runs`).
6. Hand-labeling ~40 outputs takes 1–2 hours of manual work and is required for `F3` credibility.
