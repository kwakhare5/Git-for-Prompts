# F8 Study Report — Grocer Router & CFPB Triage

Real-world evaluation runs executed locally with `gitforprompts` CLI (`SQLite`, `.gitforprompts/bundles.db`) on free-tier Groq models.

## Setup & Split
- **Studies:**
  1. `grocer-router` ([studies/grocer](../studies/grocer)): `40` cases (`20 dev` / `20 held-out`, seeded `--seed 42`), `10` prompt versions (`v1`–`v10`, `v9` planted regression).
  2. `cfpb-triage` ([studies/cfpb](../studies/cfpb)): `40` cases (`20 dev` / `20 held-out`, seeded `--seed 42`), `6` prompt versions (`v1`–`v6`, `v5` planted regression).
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
- **Limits:** `20 dev` / `20 held-out` cases per app (`N=3` repeats), single judge model (`qwen/qwen3.8-27b`), `20` blind audit labels per app rather than `~40` human labels, and incomplete Grocer baseline sweep (`v1`–`v7`, `v10`, `held-out`) due to free-tier `200k` TPD quota.
- **Prior Art:**
  - `promptbisect` / `prompt-bisect` (prompt history bisecting; Git for Prompts pairs bisect steps with bootstrap verdicts and word diffs).
  - `Opik Agent Optimizer` (Comet) & `GEPA` (Agrawal et al. 2025, arXiv `2507.19457`).
  - `evalproof`, `flowprompt`, `promptfoo`, `Inspect`, and `Langfuse` (mature production eval/observability suites—use those for production workloads).

---

## 5. Post-Audit Re-Run & Before/After Comparison (2026-12-11)

Re-executed both studies locally in isolated SQLite workspaces (`gitforprompts` CLI, `--seed 42`, `N=3`, `--concurrency 1`) after fixing two issues surfaced during the codebase audit:
1. **Model Catalog Alignment:** Live provider queries showed the configured Groq organization serves `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, and `allam-2-7b` (`llama-3.1-8b-instant` / `llama-3.3-70b-versatile` returned `404`), while previously configured OpenRouter `:free` IDs had been retired upstream and were replaced on `audit-fixes` with `:free` variants verified at the time.
2. **CFPB Benchmark & Prompt Alignment ([studies/cfpb](../studies/cfpb)):** Revised expected categories for cases `08`, `09`, and `21`, changed `"issue"` grading criteria from un-prompted exact CSV taxonomy strings to semantic complaint-issue summaries (keeping `"product"` strict), and fixed `v03`/`v04` so MOHELA Rule 5 no longer overrode Credit Bureau Rule 2.

The rerun changed both the prompts and the rubric. The 40 case names, input texts, and file order are identical to the original fixture. The original rules and bundles are available at commit `d4182c2`. The revised categories for cases 08, 09, and 21 reflect the branch review. Their assignments against the original CFPB records have not been independently confirmed. The CFPB held-out score comes from the revised benchmark after prior exposure to the held-out set.

The reported model availability is historical. The Grocer smoke check is a cheaper separate workflow and does not supply bootstrap or held-out evidence.

### Before vs. After Metrics (`dev` & `held-out`, `N=3`, judge `groq/qwen/qwen3.8-27b`)

| Study | Check / Pair | Baseline (`main`) | Post-Fix (`audit-fixes`) | Change |
|---|---|---:|---:|---|
| `cfpb-triage` *(exec: `openai/gpt-oss-20b`)* | `v1` (`dev`) | `0 / 60` (`0.0%`) | `4 / 60` (`6.7%`) | Baseline prompt remains near floor |
| `cfpb-triage` | `v4` (`dev`) | `4 / 60` (`6.7%`) | **`44 / 60` (`73.3%`)** | **`+66.6` pts** (`0` errors) |
| `cfpb-triage` | `v5` (`dev`, regression) | `0 / 60` (`0.0%`) | `1 / 58` (`2.5%` paired, `2/60` err) | Confirms planted regression collapses pass rate |
| `cfpb-triage` | `compare v1 -> v4` | `CAN'T TELL` (`+6.7`, CI `0.0..+16.7`) | **`BETTER` (`+66.7`, CI `+48.3..+85.0`)** | Now separates `v4` cleanly from `v1` |
| `cfpb-triage` | `compare v4 -> v5` | `CAN'T TELL` (`-6.7`, CI `-16.7..0.0`) | **`WORSE` (`-70.8`, CI `-87.5..-51.7`)** | Planted regression now statistically caught |
| `cfpb-triage` | `bisect v1..v5` | Not run *(v4->v5 stopped)* | `CAN'T TELL` at `v1 -> v5` (`-4.2`, CI `-16.7..+5.0`) | Honest stop (`v1` & `v5` both near floor) |
| `cfpb-triage` | `v4` (`held-out`) | `0 / 21` (`0.0%`, `39/60` err `UNRELIABLE`) | **`31 / 59` (`52.5%`, `1/60` err)** | 52.5% valid pass rate on the revised held-out set |
| `grocer-router` *(exec: `openai/gpt-oss-120b`)* | `v1` (`dev`) | Not run (`200k` TPD exhausted) | **`48 / 60` (`80.0%`, `0` err)** | Baseline measured cleanly |
| `grocer-router` | `v8` (`dev`) | `60 / 60` (`100.0%`, `0` err) | `60 / 60` (`100.0%`, `0` err) | Reproduces `100.0%` cleanly |
| `grocer-router` | `v9` (`dev`, regression) | `55 / 58` (`94.8%`, `2/60` err) | `57 / 60` (`95.0%`, `0` err) | Reproduces 1-case drop (`0` errors) |
| `grocer-router` | `compare v1 -> v8` | Not run (`200k` TPD exhausted) | **`BETTER` (`+20.0`, CI `+6.7..+36.7`)** | The recorded dev comparison favored v8 |
| `grocer-router` | `compare v8 -> v9` | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | `CAN'T TELL` (`-5.0`, CI `-15.0..0.0`) | Honest `CAN'T TELL` for 1-of-20 case shift |
| `grocer-router` | `bisect v1..v9` | `v8 -> v9` stopped | `CAN'T TELL` at `v1 -> v9` (`+15.0`, CI `-3.3..+35.0`) | Stopped honestly before wasting mid-point runs |
| `grocer-router` | `v8` (`held-out`) | Not run (`200k` TPD exhausted) | **`56 / 56` (`100.0%`, `4/60` err)** | Single-version check, with four error attempts |

> Note: An initial attempt to run `grocer-router` on `openai/gpt-oss-20b` immediately after `cfpb-triage` exhausted `20b`'s remaining `200,000` TPD quota (`20/60` errors on `v1`, `60/60` on `v8`/`v9`) and was cleanly isolated as `UNRELIABLE`; re-running on Grocer's native `openai/gpt-oss-120b` model completed all checks with `0` `dev` errors and `4/60` (`6.7%`) `held-out` errors.

## 6. Grocer smoke check (2026-12-12)

Ran the ten saved dev cases against v8 and v9 on Groq `openai/gpt-oss-120b` with deterministic JSON and capability grading. The run used a hard cap of 20 execution requests and zero judge calls.

| Bundle | Correct / valid | Provider errors |
|---|---:|---:|
| v8 | 9 / 9 | 1 / 10 (HTTP 429, tokens per minute) |
| v9 | 9 / 10 | 0 / 10 |

After the first rate limit, resumed the remaining 16 requests with a 25-second delay between requests. v9 sent case `32-reorder-same-as-last-time` to `chat` instead of `reorder`. This is a one-repeat dev smoke result. The earlier formal study and held-out results are recorded above.

An assistant also reviewed 20 saved Grocer dev answers against JSON and routing criteria. It marked 19 pass and one fail, the same reorder routing error. Store availability, prices, and completed cart or address actions were outside the rubric. Human calibration and a paired comparison on fresh held-out cases remain open.
