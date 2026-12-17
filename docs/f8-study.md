# Grocer Router Study Report

Real-world evaluation runs executed locally on `grocer-router` ([studies/grocer](../studies/grocer)) with the `gitforprompts` CLI (`SQLite`, `.gitforprompts/bundles.db`) on free-tier Groq models.

## Setup & Split
- **Study:** `grocer-router` ([studies/grocer](../studies/grocer)) — `40` cases (`20 dev` / `20 held-out`, seeded `--seed 42`), `10` prompt versions (`v1`–`v10`, with `v9` as a planted regression).
- **Models & Repeat Count:** `N=3` runs/case on `dev` (`--concurrency 1` with `Retry-After` pacing against Groq free-tier `8,000 TPM` / `200,000 TPD` limits).
  - Execution model: `groq/openai/gpt-oss-120b`
  - Separate judge model: `groq/qwen/qwen3.8-27b` (`llama-3.3-70b-versatile` returned HTTP `404` on this Groq org)

---

## 1. Initial Study (`dev`, `N=3`)

| Version | Pass / Valid | Errors | Pass Rate | Tokens (In / Out) | API Duration |
|---|---:|---:|---:|---:|---:|
| `v8` | `60 / 60` | `0 / 60` | `100.0%` | `131,998 / 17,982` | `93.41s` |
| `v9` *(planted regression)* | `55 / 58` | `2 / 60` | `94.8%` | `106,998 / 16,798` | `264.52s` |

### Bootstrap Comparison (`2,000` resamples, `95%` CI) & Bisect
| Pair | Verdict | Delta (pts) | 95% CI | Outcome |
|---|---|---:|---:|---|
| `v8 → v9` | `CAN'T TELL` | `-5.0` | `-15.0` to `0.0` | `v9` dropped `32-reorder-same-as-last-time` to `0/3`, but `1` case in `20` was not enough for the 95% CI to clear `0`; `bisect 8 9` stopped cleanly |

**Takeaway:** At `N=3` on `20` dev cases, a subtle 1-case regression (`-5.0` pts) returned `CAN'T TELL` rather than overclaiming statistical confidence, even though the single case visibly regressed.

---

## 2. Judge Calibration (`judge-check`, `groq/qwen/qwen3.8-27b`)

| Version | Sample (Blind-Labelled Outputs) | Raw Agreement | Cohen's Kappa | Order-Swap Flip | Tokens (In / Out) |
|---|---:|---:|---:|---:|---:|
| `v9` | `20` | `100.0%` | `1.000` (**very good**) | `0.0%` (`0/20`) | `12,993 / 2,876` |

> **Note:** The `20` `grocer-router v9` outputs above were blind-labelled (with `judge_status` and `judge_reason` stripped) during Phase 1 validation. Self-labelling `40` outputs remains part of Phase 2.

---

## 3. Held-Out Check & Error Isolation
- An initial attempt to run `grocer-router` on `openai/gpt-oss-20b` exhausted `20b`'s remaining `200,000` TPD quota (`20/60` errors on `v1`, `60/60` on `v8`/`v9`) and was cleanly isolated as `UNRELIABLE`.
- Re-running on Grocer's native `openai/gpt-oss-120b` model completed `v1`, `v8`, `v9`, and `bisect v1..v9` on `dev` with `0` errors, and ran `v8` on `held-out` (`56 / 56` valid, `100.0%`, `4 / 60` provider errors excluded from pass rate and logged in `held_out_runs`).

---

## 4. Recorded Runs Summary (Initial vs. 2026-12-11 Rerun, `N=3`, `groq/openai/gpt-oss-120b`)

| Check / Pair | Initial study | December 11 rerun | Observation |
|---|---:|---:|---|
| `v1` (`dev`) | Not run (`200k` TPD exhausted) | **`48 / 60` (`80.0%`, `0` err)** | Baseline measured cleanly |
| `v8` (`dev`) | `60 / 60` (`100.0%`, `0` err) | `60 / 60` (`100.0%`, `0` err) | Reproduces `100.0%` cleanly |
| `v9` (`dev`, regression) | `55 / 58` (`94.8%`, `2/60` err) | `57 / 60` (`95.0%`, `0` err) | Reproduces 1-case drop (`0` errors) |
| `compare v1 -> v8` | Not run (`200k` TPD exhausted) | **`BETTER` (`+20.0`, CI `+6.7..+36.7`)** | Recorded dev comparison favored `v8` |
| `compare v8 -> v9` | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | Honest `CAN'T TELL` for 1-of-20 case shift |
| `bisect v1..v9` | `v8 -> v9` stopped | `CAN'T TELL` at `v1 -> v9` (`+15.0`, CI `-3.3..+35.0`) | Stopped honestly before wasting mid-point runs |
| `v8` (`held-out`) | Not run (`200k` TPD exhausted) | **`56 / 56` (`100.0%`, `4/60` err)** | Single-version check, with 4 error attempts |

---

## 5. Grocer Smoke Check (2026-12-12)

Ran `10` saved dev cases against `v8` and `v9` on Groq `openai/gpt-oss-120b` with deterministic JSON and capability grading, a hard cap of `20` execution requests, and zero judge calls:

| Bundle | Correct / valid | Provider errors |
|---|---:|---:|
| `v8` | `9 / 9` | `1 / 10` (HTTP 429, tokens per minute) |
| `v9` | `9 / 10` | `0 / 10` |

After the first rate limit, the remaining `16` requests resumed with a 25-second delay between requests. `v9` sent case `32-reorder-same-as-last-time` to `chat` instead of `reorder`. This is a 1-repeat dev smoke result and does not supply bootstrap or held-out evidence.

---

## 6. Phase 2 Remaining Work & Prior Art
- **Remaining for Phase 2:** Evaluate versions `v2`–`v7` and `v10`, run a paired comparison on the fresh `held-out` split, and calibrate against `40` self-labelled outputs.
- **Explicit Limits:** Phase 1 data uses `20` dev / `20` held-out cases, `N=3` repeats per case, one judge model (`groq/qwen/qwen3.8-27b`), and `20` blind-labelled outputs. Historical model availability reflects the dates recorded above.
- **Prior Art:**
  - `promptbisect` / `prompt-bisect` (prompt history bisecting; Git for Prompts pairs bisect steps with bootstrap verdicts and word diffs).
  - `Opik Agent Optimizer` (Comet) & `GEPA` (Agrawal et al. 2025, arXiv `2507.19457`).
  - `evalproof`, `flowprompt`, `promptfoo`, `Inspect`, and `Langfuse` (mature production eval/observability suites—use those for production workloads).
