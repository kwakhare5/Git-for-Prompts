# Git for Prompts v1 product requirements

Version 1 was finalized on December 7, 2026. The shipped evaluation workflow and its study limits are documented below.

------------------------------------------------------------
1. THE PROBLEM AND WHO IT IS FOR
------------------------------------------------------------
You change an AI prompt to fix one bug. Now you cannot tell if the prompt got better overall or broke something else. Today most people try a few messages by hand and guess.

AI answers also change from run to run. So one run proves nothing. A test that passes once might fail the next time.

Who it is for:
- You, tuning the Grocer prompt (turns "2 kg onions and a litre of milk" into an order).
- Developers who want to measure whether prompt edits help across repeated test cases.

------------------------------------------------------------
2. GOAL AND ONE-LINE PITCH
------------------------------------------------------------
The CLI and web studio let developers compare two prompt versions, see the measured difference and its uncertainty, check judge agreement with human labels, and look for a regression in saved history when comparisons are decisive.

This is a portfolio project for single-turn prompts. It brings established evaluation methods into one versioned workflow and documents how they behaved on Grocer and CFPB Triage.

------------------------------------------------------------
3. PRODUCT SCOPE
------------------------------------------------------------
The foundation includes Clerk sign-in and user isolation, version snapshots and word diffs, the Monaco editor, and scoped API keys for prompt sync.

The CLI stores evaluations in SQLite and the web studio stores them in Postgres. Both use the shared `@gfp/core` engine and support JSON or CSV case import. `push` and `pull` transfer prompt versions.

------------------------------------------------------------
4. FEATURES
------------------------------------------------------------
F0. Judge-error isolation (no fake failures)
- If the judge reply is unreadable/malformed JSON, fails Zod validation, or the AI call fails, the attempt is marked `error`, never `fail`.
- Errors are excluded from pass rates and shown explicitly (`"3 of 200 attempts errored"`).
- If more than 10% of attempts in a run or comparison error, the tool flags the result as unreliable and refuses to give a `BETTER`/`WORSE` verdict.

F1. Repeat runs & separate judge model
- Run every test case `N` times per version (default `5`, configurable).
- Append attempts with a run number for each version and case. Fresh runs and retries preserve previous attempts.
- Show per case (`"passed 4 of 5"`) and per version (overall pass rate).
- Execution model/provider and Judge model/provider are configured independently in `@gfp/core`, CLI (`--provider`, `--model`, `--judge-provider`, `--judge-model`, config), and Web (`EXECUTION_MODEL` / `EVALUATION_MODEL`). Defaults to same provider/model only if no separate judge is set.

F2. Honest verdict between two versions (`compare`)
- Input: Version A and Version B, same split (`dev` by default), same `N`.
- Method: Paired case-level bootstrap (2,000 resamples at 95% two-sided confidence). Each resample samples test cases with replacement and computes the difference in pass rates between B and A.
- Output verdict:
  - `BETTER`: entire 95% range is strictly above `0`.
  - `WORSE`: entire 95% range is strictly below `0`.
  - `CAN'T TELL`: 95% range includes `0`.
  - `UNRELIABLE`: more than 10% of attempts errored on either version, or there are no usable pairs.
- Reports score gap and 95% range (e.g. `"+8 points, range -2 to +17"`), error counts, and total tokens/time.
- A decisive verdict requires at least 10 paired cases and at least 90% coverage of selected cases. Below that floor, return `CAN'T TELL` unless the error or no-evidence rule requires `UNRELIABLE`.
- CLI `compare` exits nonzero on `WORSE` or `UNRELIABLE`.
- Web `compare` tab displays the exact same verdict, range, errors, and cost.

F3. Judge check (`label` and `judge-check`)
- Human labeling allows a reviewer to mark saved model outputs as `pass` or `fail`.
  - CLI `label`: interactive terminal review (`p` pass / `f` fail / `s` skip / `q` quit and resume).
  - Web **Judge Check** tab: card-by-card pass/fail/skip click UI.
- Agreement check: Run the AI judge on those same labeled answers and report:
  - Raw agreement percentage.
  - Cohen's Kappa with bands of below 0.4 (weak), 0.4 to below 0.6 (fair), 0.6 through 0.8 (good), and above 0.8 (very good).
- Consistency checks (2 extra runs per labeled answer):
  - **Order-swap run**: place `Evaluation criteria` *before* `Actual output` in the judge prompt and report flip rate vs. normal order.
  - **Plain repeat run**: re-run the normal judge prompt and report plain repeat flip rate.
- If the latest judge check with valid agreement pairs for the selected provider and model has Kappa `< 0.4`, `compare` verdicts print/display a weak-judge warning banner.

F4. Find the bad edit (`bisect`)
- Input: known-good version `G` and bad version `B` on `dev`.
- Binary-searches versions between `G` and `B` using `F2` (`compare`) at each midpoint until it isolates the first version where quality dropped, then displays the word-level diff of that edit.
- Attempt reuse: reuse compatible successful `dev` attempts, retry failed or missing work, and keep past attempts for inspection. Use `--fresh` or the UI toggle for an intentionally fresh run.
- Honest stops:
  - If any step returns `CAN'T TELL` or `>10%` errors, stop immediately and report where it stopped instead of guessing.
  - Report `"no single bad edit found"` only when decisive adjacent checks support that conclusion. An inconclusive transition stops the search.

F5. Dev and held-out split (`split`)
- Splits test cases between `dev` and `held-out` and saves the assignment on `test_cases.split`. Re-splitting requires an explicit override.
- Any test cases added *after* running `split` default to `dev` so `held-out` remains frozen.
- All tuning, `compare`, and `bisect` use `dev` by default.
- `held-out` runs are recorded in `held_out_runs`. Running `held-out` more than once triggers a visible warning that the held-out set may be overfit/spoiled.

F6. Cost and time per attempt
- Record `tokens_in`, `tokens_out`, and `duration_ms` for both the execution call and the judge call on every attempt.
- If a provider omits token counts, store `null` and display `"unknown"` — never fabricate numbers.
- Sum tokens and total duration in every run, compare, bisect, and judge-check report.

F7. Small, capped auto-fix (`fix`) — DEFERRED / OUT OF SCOPE FOR v1
- Cut for v1 to keep scope focused on `F0`–`F6` + `F8`. Reserved as a future enhancement (1-round failure diagnosis, 2–3 immutable candidate versions, paired bootstrap check on `dev`, single `held-out` check).

F8. Dual real-world study: Grocer + second open-world dataset (the write-up)
- Run the full honest loop on **two** real-world prompt tasks:
  1. **Grocer**: ~40 real Grocer test cases (plain `inputText` + `expectedCriteria`, via JSON/CSV import) and ~5–10 Grocer prompt versions (with at least 1 known or planted regression).
  2. **Second real-world internet case study**: a messy, real-world extraction/classification prompt dataset from an open-source repo or real-world corpus (not a famous memorized benchmark like MMLU/GSM8K) to test generalization beyond a single app.
- Run both studies on free-tier models (Groq, OpenRouter free models, or local Ollama).
- Publish a short write-up in the repo with real numbers across both apps: how many apparent wins were `CAN'T TELL`, judge Kappa + flip rates, whether `bisect` caught the bad edit, held-out confirmation, and explicit limits (~40 cases per app, one judge model).
- The study report records repeat runs, historical held-out results, and assistant-labeled checks. A human reviewer and unused held-out cases are still needed for human calibration and a fresh comparison. [F8 study report](docs/f8-study.md)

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

5b. Shared storage contract
- `prompts` holds prompt metadata and the current version.
- `versions` (keep immutable history, `version_number`, `content`, `bundle`, `commit_message`, `variables`).
- `test_cases` stores `split` as `dev` or `held_out`. New cases start in `dev`.
- `attempts`:
  - `id`, `version_id`, `test_case_id`, `run_number`, `status` (`'pass' | 'fail' | 'error'`), `actual_output` (nullable on execution failure), `judge_reason`, `error_message`, `exec_model`, `judge_model`, `exec_tokens_in`, `exec_tokens_out`, `judge_tokens_in`, `judge_tokens_out`, `exec_duration_ms`, `judge_duration_ms`, `created_at`.
  - Indexed on `(version_id, test_case_id, run_number)`.
- `human_labels`:
  - `id`, `attempt_id` (unique per labeled attempt), `label` (`'pass' | 'fail'`), `created_at`.
- `judge_checks`:
  - `id`, `prompt_id`, `judge_model`, `sample_size`, `raw_agreement`, `cohens_kappa`, `order_swap_flip_rate`, `repeat_flip_rate`, `tokens_in`, `tokens_out`, `duration_ms`, `created_at`.
- `compare_reports`:
  - `id`, `prompt_id`, `version_a_id`, `version_b_id`, `split`, `runs_per_case`, `verdict` (`'BETTER' | 'WORSE' | 'CANT_TELL' | 'UNRELIABLE'`), `gap_points`, `ci_low`, `ci_high`, `error_rate_a`, `error_rate_b`, `total_tokens_in`, `total_tokens_out`, `total_duration_ms`, `weak_judge_warning`, `created_at`.
- `held_out_runs`:
  - `id`, `prompt_id`, `version_id`, `compare_report_id` (nullable), `created_at`.
- Postgres adds `api_keys` and `evaluation_leases`. [Storage details](ARCHITECTURE.md)

5c. CLI commands (`packages/cli`)
- Updated existing: `run <name> [-n 5] [--split dev|held-out] [--provider ...] [--model ...] [--judge-provider ...] [--judge-model ...]`.
- New commands:
  - `test-import <name> <file.json|csv>` — bulk import test cases.
  - `split <name>` — assign 50/50 `dev` / `held-out` split once.
  - `compare <name> <vA> <vB> [-n 5] [--split dev|held-out]` reports the verdict, gap, confidence interval, errors, tokens and duration.
  - `label <name> [version]` — interactive terminal labeling (`p`/`f`/`s`/`q`).
  - `judge-check <name>` — agreement, Kappa, order-swap & repeat flip rates.
  - `bisect <name> <goodV> <badV> [-n 5] [--fresh]` — isolates bad edit and prints word diff.

5d. Web UI (`/dashboard/prompts/[id]/...`)
- The landing page introduces the workflow and links to the study report.
- Studio tabs:
  - **Overview** shows the prompt history. **Editor** saves versions, and **Diff** compares version contents.
  - **Tests** (updated): JSON/CSV import, `dev`/`held-out` split badge + one-time split trigger, repeat-run launcher (`N`), per-case `X/N` pass + errors + judge reasons + tokens/time.
  - **Compare** (updated): Version A vs B, honest verdict badge (`BETTER` / `WORSE` / `CAN'T TELL` / `UNRELIABLE`), bootstrap range, weak-judge warning if Kappa < 0.4, error counts, total cost/time, and saved compare history.
  - **Judge Check** (new tab): card-by-card human labeling UI, agreement/Kappa/flip-rate report runner, and `held-out` run log.
  - **Bisect** (new tab): pick good & bad versions, run bisect, view step-by-step trace + word diff of culprit edit.
- Web Run, Compare, Judge Check, and Bisect stream progress and allow one active evaluation per prompt. A concurrent request for that prompt gets HTTP 409 before any provider call. Run, Compare, and Bisect save attempts as they finish and reuse compatible attempts on retry.

------------------------------------------------------------
6. RELEASE STATUS
------------------------------------------------------------
The v1 feature set is released on the web studio and implemented in the repository CLI. The reported studies use Grocer and CFPB Triage. The evidence still needs human calibration and a comparison on unused held-out cases. [Study results and limits](docs/f8-study.md)

------------------------------------------------------------
7. HOW WE KNOW EACH PART WORKS
------------------------------------------------------------
- F0: Fake judge returning junk / invalid JSON / throwing produces `error`, never `fail`, is excluded from pass rate, and >10% errors returns `UNRELIABLE`.
- F1: Fake model with known pass/fail pattern over `N=5` stores 5 attempts per case and exact per-case/overall pass rates.
- F2: Self-comparison and identical ties return `CAN'T TELL`; clear regression (e.g. 90% vs 40%) returns `WORSE` (and CLI exits non-zero); 5-case set returns `CAN'T TELL` more often than 40-case set.
- F3: Hand-crafted label fixture matches manual agreement and Cohen's Kappa calculations; flip-prone fake judge triggers expected swap/repeat flip rates; Kappa `< 0.4` surfaces warning on `compare`.
- F4: An eight-version fixture with decisive midpoint checks isolates the planted regression at v5 and prints its diff. A gradual slide stops at the first inconclusive transition. More than 10% errors also halts the search.
- F5: Split persists deterministically; new cases added post-split default to `dev`; running `held-out` twice logs both and surfaces warning.
- F6: Report totals equal sum of attempt tokens/durations; missing provider usage displays `"unknown"`.
- Overall: All unit, real-Postgres integration, lint, typecheck, build, and Web E2E checks pass with zero paid API keys.

------------------------------------------------------------
8. WHAT IT IS NOT
------------------------------------------------------------
- No agent or multi-step trajectory testing. Single-turn prompts only.
- The published studies use real use cases. Automated product tests also use synthetic fixtures.
- The published studies used free-tier API access. Provider credentials and quota depend on the selected models and account.
- Webhooks, scheduled evals, a GitHub Action for running evaluations, and SaaS billing are outside v1. The repository uses GitHub Actions for CI.
- No `push`/`pull` sync expansion for test cases or attempt history.
- No auto-fix loop in v1 (`F7` deferred out of v1 scope).
- No claim that it replaces `promptfoo`, `Langfuse`, or `Inspect`.

------------------------------------------------------------
9. RISKS, HONEST LIMITS AND PRIOR ART
------------------------------------------------------------
Related prompt evaluation and optimization projects:
- `promptbisect` / `prompt-bisect`: existing prompt bisect tools. Ours differs by pairing each bisect step with bootstrap verdict checks and word-level diffs inside a versioned prompt store.
- `Opik Agent Optimizer` (Comet): optimizes prompts, checks held-out data, saves new versions.
- `GEPA` explores reflective prompt optimization and informed the deferred F7 proposal.
- `evalproof` and `flowprompt`: small projects in a similar space. Re-read before publishing and note differences honestly.
- `promptfoo`, `Inspect`, and `Langfuse`: mature production eval/tracking tools ("if you need a production tool, use these").

The portfolio work combines repeated runs, bootstrap comparisons, judge checks, bisect, and held-out evaluation with prompt version history.

Key risks:
1. Small dataset (~20 dev / ~20 held-out) produces wide CIs and frequent `CAN'T TELL` verdicts (which is statistically honest).
2. Free-tier rate limits (`versions × cases × N × 2` LLM calls); lower `N` if needed and document it.
3. Judge quality (`Kappa < 0.4` weakens conclusions; report honestly).
4. Gradual regressions won't isolate to one commit in `bisect`.
5. Spoiling `held-out` by peeking more than once (tracked by `held_out_runs`).
6. Hand-labeling ~40 outputs takes 1–2 hours of manual work and is required for `F3` credibility.
