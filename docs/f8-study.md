# F8 Study Report — Grocer Router & CFPB Triage

Real-world evaluation runs executed locally with `gitforprompts` CLI (`SQLite`, `.gitforprompts/bundles.db`) on free-tier Groq models.

## Setup & Split
- **Studies:**
  1. `grocer-router` ([studies/grocer](file:///d:/Git%20for%20Prompts/studies/grocer)): `40` cases (`20 dev` / `20 held-out`, seeded `--seed 42`), `10` prompt versions (`v1`–`v10`, `v9` planted regression).
  2. `cfpb-triage` ([studies/cfpb](file:///d:/Git%20for%20Prompts/studies/cfpb)): `40` cases (`20 dev` / `20 held-out`, seeded `--seed 42`), `6` prompt versions (`v1`–`v6`, `v5` planted regression).
- **Models & Repeat Count:** `N=3` runs/case on `dev` (`--concurrency 1` with `Retry-After` pacing against Groq free-tier `8,000 TPM` / `200,000 TPD` limits).
  - `grocer-router` exec: `groq/openai/gpt-oss-120b`
  - `cfpb-triage` exec: `groq/openai/gpt-oss-20b` (used after `120b` hit its `200,000` TPD cap)
  - Separate judge (both studies): `groq/qwen/qwen3.8-27b` (`llama-3.3-70b-versatile` returned HTTP `404` on this Groq org)

---

## 1. Repeat-N & Bootstrap Compare Results (`dev`, `N=3`)

| Study | Version | Pass / Valid | Errors | Pass Rate | Tokens (In / Out) | API Duration |
|---|---|---:|---:|---:|---:|---:|
| `grocer-router` | `v8` | `60 / 60` | `0 / 60` | `100.0%` | `131,998 / 17,982` | `93.41s` |
| `grocer-router` | `v9` *(planted regression)* | `55 / 58` | `2 / 60` | `94.8%` | `106,998 / 16,798` | `264.52s` |
| `cfpb-triage` | `v1` *(baseline)* | `0 / 60` | `0 / 60` | `0.0%` | `46,557 / 18,441` | `61.66s` |
| `cfpb-triage` | `v4` *(examples + rubric)* | `4 / 60` | `0 / 60` | `6.7%` | `79,831 / 19,263` | `68.62s` |
| `cfpb-triage` | `v5` *(planted regression)* | `0 / 60` | `0 / 60` | `0.0%` | `50,708 / 14,988` | `61.06s` |

### Bootstrap Comparisons (`2,000` resamples, `95%` CI) & Bisect
| Study | Pair | Verdict | Delta (pts) | 95% CI | Outcome |
|---|---|---|---|---|---|
| `grocer-router` | `v8 → v9` | `CAN'T TELL` | `-5.0` | `-15.0` to `0.0` | `v9` dropped `32-reorder-same-as-last-time` to `0/3`, but `1` case in `20` was not enough for the 95% CI to clear `0`; `bisect 8 9` stopped cleanly |
| `cfpb-triage` | `v1 → v4` | `CAN'T TELL` | `+6.7` | `0.0` to `+16.7` | `v4` lifted 2 cases (`11-21930759`, `36-18916115` to `2/3`), CI touched `0.0` |
| `cfpb-triage` | `v4 → v5` | `CAN'T TELL` | `-6.7` | `-16.7` to `0.0` | `bisect 4 5` stopped honestly when baseline `v4 → v5` returned `CAN'T TELL` |

**Takeaway:** Across `3` pairwise comparisons, **`3` of `3` returned `CAN'T TELL`** at `N=3` on `20` dev cases—showing how small datasets and subtle 1-case regressions (`-5.0` to `±6.7` pts) fail to clear statistical confidence even when a single case visibly regressed.

---

## 2. Judge Calibration (`judge-check`, `groq/qwen/qwen3.8-27b`)

> **Disclosure:** The `40` labels below (`20` `cfpb-triage v4` + `20` `grocer-router v9`) were graded **blind** (with `judge_status` and `judge_reason` stripped) by the AI coding assistant at Karan's direction rather than typed manually by a human reviewer. True human labeling remains a future verification step.

| Study | Sample | Raw Agreement | Cohen's Kappa | Order-Swap Flip | Repeat Flip | Tokens (In / Out) |
|---|---:|---:|---:|---:|---:|---:|
| `cfpb-triage` | `20` | `90.0%` | `0.459` (**fair**) | `0.0%` (`0/20`) | `0.0%` (`0/20`) | `25,095 / 4,780` |
| `grocer-router` | `20` | `100.0%` | `1.000` (**very good**) | `0.0%` (`0/20`) | `0.0%` (`0/20`) | `12,993 / 2,876` |

**Takeaway:** On `cfpb-triage`, `90.0%` raw agreement still yielded only `0.459` Kappa (`fair`) because heavy failure class imbalance inflated raw agreement.

---

## 3. Held-Out Check & Error Isolation (`F0`, `F5`)
- **`cfpb-triage v4` (`held-out`, `N=3`):** `0 / 21` valid (`0.0%`), **`39 / 60` errored (`UNRELIABLE >10% errors`)** — `38` Groq `429` TPD exhaustion responses on `qwen/qwen3.8-27b` and `1` `400` malformed JSON error on `openai/gpt-oss-20b` (`66,031` in / `16,288` out · `60.23s`).
- Errors were excluded from pass rate (`0/21`, not `0/60`), flagged `UNRELIABLE`, and logged in `held_out_runs`.
- `grocer-router` `v1`–`v7`, `v10`, and `held-out` were not executed after exhausting `openai/gpt-oss-120b`'s `200,000` daily token cap.

---

## 4. Explicit Limits & Prior Art
- **Limits:** `20 dev` / `20 held-out` cases per app (`N=3` repeats), single judge model (`qwen/qwen3.8-27b`), `20` blind audit labels per app rather than `~40` human labels, and incomplete Grocer full-history sweep due to free-tier `200k` TPD quota.
- **Prior Art:**
  - `promptbisect` / `prompt-bisect` (prompt history bisecting; Git for Prompts pairs bisect steps with bootstrap verdicts and word diffs).
  - `Opik Agent Optimizer` (Comet) & `GEPA` (Agrawal et al. 2025, arXiv `2507.19457`).
  - `evalproof`, `flowprompt`, `promptfoo`, `Inspect`, and `Langfuse` (mature production eval/observability suites—use those for production workloads).
