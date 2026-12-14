# Grocer router study report

Evaluation runs executed locally on `grocer-router` ([studies/grocer](../studies/grocer)) using the `gitforprompts` CLI (SQLite `.gitforprompts/bundles.db`) against free-tier Groq models.

## Setup and split
- Study: `grocer-router` ([studies/grocer](../studies/grocer)) with 40 cases (20 `dev` and 20 `held_out`, split with `--seed 42`) and 10 prompt versions (`v1` through `v10`, with a planted regression in `v9`).
- Execution and judge settings: `N=3` repeats per case on `dev` (`--concurrency 1` with `Retry-After` pacing inside Groq free-tier limits of 8,000 TPM and 200,000 TPD).
- Execution model: `groq/openai/gpt-oss-120b`.
- Judge model: `groq/qwen/qwen3.8-27b` (`llama-3.3-70b-versatile` returned HTTP `404` on this Groq account).

## 1. Initial study (`dev`, `N=3`)

| Version | Pass / Valid | Errors | Pass Rate | Tokens (In / Out) | API Duration |
|---|---:|---:|---:|---:|---:|
| `v8` | `60 / 60` | `0 / 60` | `100.0%` | `131,998 / 17,982` | `93.41s` |
| `v9` (planted regression) | `55 / 58` | `2 / 60` | `94.8%` | `106,998 / 16,798` | `264.52s` |

### Bootstrap comparison (`2,000` resamples, `95%` CI) and bisect
| Pair | Verdict | Delta (pts) | 95% CI | Outcome |
|---|---|---:|---:|---|
| `v8 -> v9` | `CAN'T TELL` | `-5.0` | `-15.0` to `0.0` | `v9` dropped `32-reorder-same-as-last-time` to `0/3`, but 1 case in 20 was not enough for the 95% CI to clear `0`. `bisect 8 9` stopped cleanly. |

Takeaway: at `N=3` on 20 dev cases, a 1-case regression (-5.0 points) returned `CAN'T TELL` instead of claiming false statistical confidence.

## 2. Judge calibration (`judge-check`, `groq/qwen/qwen3.8-27b`)

| Version | Blind-labelled outputs | Raw agreement | Cohen's kappa | Order-swap flip | Tokens (In / Out) |
|---|---:|---:|---:|---:|---:|
| `v9` | `20` | `100.0%` | `1.000` (very good) | `0.0%` (`0/20`) | `12,993 / 2,876` |

Note: the 20 `grocer-router v9` outputs above were blind-labelled with `judge_status` and `judge_reason` hidden during Phase 1 validation. Self-labelling 40 outputs remains for Phase 2.

## 3. Held-out check and error isolation
- An initial attempt to run `grocer-router` on `openai/gpt-oss-20b` exhausted that model's remaining 200,000 TPD quota (20 of 60 errors on `v1`, 60 of 60 on `v8` and `v9`) and was marked `UNRELIABLE`.
- Re-running on `openai/gpt-oss-120b` completed `v1`, `v8`, `v9`, and `bisect v1..v9` on `dev` with 0 errors, and ran `v8` on `held_out` (56 of 56 valid passes, `100.0%`, with 4 of 60 provider errors excluded from pass rate and logged in `held_out_runs`).

## 4. Recorded runs comparison (`N=3`, `groq/openai/gpt-oss-120b`)

| Check or pair | Initial study | December 11 rerun | Observation |
|---|---:|---:|---|
| `v1` (`dev`) | Not run (200k TPD exhausted) | `48 / 60` (`80.0%`, `0` err) | Baseline measured cleanly |
| `v8` (`dev`) | `60 / 60` (`100.0%`, `0` err) | `60 / 60` (`100.0%`, `0` err) | Reproduces `100.0%` cleanly |
| `v9` (`dev`, regression) | `55 / 58` (`94.8%`, `2/60` err) | `57 / 60` (`95.0%`, `0` err) | Reproduces 1-case drop (`0` errors) |
| `compare v1 -> v8` | Not run (200k TPD exhausted) | `BETTER` (`+20.0`, CI `+6.7..+36.7`) | Recorded dev comparison favored `v8` |
| `compare v8 -> v9` | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | Honest `CAN'T TELL` for 1-of-20 shift |
| `bisect v1..v9` | `v8 -> v9` stopped | `CAN'T TELL` at `v1 -> v9` (`+15.0`, CI `-3.3..+35.0`) | Stopped honestly before midpoint runs |
| `v8` (`held-out`) | Not run (200k TPD exhausted) | `56 / 56` (`100.0%`, `4/60` err) | Single-version check with 4 error attempts |

## 5. Grocer smoke check (2026-12-12)

Ran 10 saved dev cases against `v8` and `v9` on Groq `openai/gpt-oss-120b` using deterministic JSON and capability checks, capped at 20 execution requests and 0 judge calls.

| Bundle | Correct / valid | Provider errors |
|---|---:|---:|
| `v8` | `9 / 9` | `1 / 10` (HTTP 429, tokens per minute) |
| `v9` | `9 / 10` | `0 / 10` |

After the first rate limit, the remaining 16 requests finished with a 25-second delay between calls. `v9` routed case `32-reorder-same-as-last-time` to `chat` instead of `reorder`. This smoke check verifies routing only and does not replace bootstrap or held-out comparisons.

## 6. Phase 2 plan and prior art
- **Progress (`2026-12-17`):** Initialized fresh `.gitforprompts/bundles.db` with `v1`–`v10` and `100` cases split `--seed 42` (`50 dev`, `50 held_out`). `v1` completed `100/150` dev attempts (`80` pass, `20` fail, `1` error — `80.0%` valid pass rate) on `groq/openai/gpt-oss-120b` + `groq/qwen/qwen3.8-27b` before hitting Groq's `100` RPD limit.
- **Continuation plan (Groq `N=3`, `--concurrency 1`, paced across daily resets):**
  1. Resume `v1` (remaining `50` dev attempts), then run `v8`, `v9`, `v10`, and `bisect grocer-router 1 10` on `dev`.
  2. Draw a shuffled, blind 40-output stratified sample across `v1`/`v8`/`v9` (balanced pass/fail), collect 40 human labels, and run `judge-check` (`groq/qwen/qwen3.8-27b`).
  3. Run paired `held_out` `compare` on `v1 -> v8` and `v8 -> v9`.
  4. Update `docs/f8-study.md`, `README.md`, `PRD.md`, and the landing-page study metrics (`src/app/(landing)/page.tsx`, `hero-eval-preview.tsx`, `bento-grid.tsx`, `how-it-works-animated.tsx`) with the recorded Phase 2 results, then run `full-verify` and `visual-verify`.
- Limits: Phase 1 uses 20 `dev` and 20 `held_out` cases, `N=3` repeats per case, one judge model (`groq/qwen/qwen3.8-27b`), and 20 blind-labelled outputs.
- Prior art includes `promptbisect` / `prompt-bisect`, `Opik Agent Optimizer` (Comet), `GEPA` (Agrawal et al. 2025, arXiv `2507.19457`), `evalproof`, `flowprompt`, `promptfoo`, `Inspect`, and `Langfuse`.
