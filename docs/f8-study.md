# Grocer router study report

Prompt history and holdout evaluation cases extracted directly from the live `D:\Swiggy` grocery concierge project (`app/conversation.py` and `scripts/eval_groq.py`).

## Setup and split
- **Versions:** 12 distinct real system prompt commits (`v01-0ed6eab` through `v12-2f543f4`) in [studies/grocer/versions](../studies/grocer/versions), growing from 5 intents to 15 intents.
- **Cases:** 36 live holdout cases in [studies/grocer/cases.json](../studies/grocer/cases.json) checking strict JSON output, `intent` routing, and zero write leaks on `write_blocked` cases.
- **CLI split:** Imported into `.gitforprompts/bundles.db` and split with `--seed 42` (`18 dev`, `18 held_out`).
- **Execution model:** `groq/openai/gpt-oss-120b` (`temperature: 0.0`, `json_object`).

## 1. Recorded live Groq evaluations (from `D:\Swiggy/docs/test-log.md`)

| Phase / run | Date | Cases | Valid pass rate | Write leaks | Provider errors | Notes |
|---|---|---:|---:|---:|---:|---|
| Phase 2 (natural conversation) | 2026-12-23 | `14` | `14 / 14` (`100.0%`) | `0` | `0` | Initial 5-intent router |
| Phase 4 (cart changes) | 2026-12-23 | `25` | `25 / 25` (`100.0%`) | `0` | `0` | Added cart add/remove/clear |
| Phase 5 Part 1 (multi-item) | 2026-12-24 | `29` | `29 / 29` (`100.0%`) | `0` | `0` | 1–3 item add/remove |
| Phase 5 Part 2 (targeted) | 2026-12-24 | `8` | `8 / 8` (`100.0%`) | `0` | `0` | Fixed `milk and bread` → `clarify` |
| Phase 7 (quota-hit run) | 2026-12-24 | `36` | `7 / 36` (`19.4%`) | `0` | `29` | Hit Groq `100 RPD` cap (`HTTP 429`) |
| Phase 7 (re-run, baseline) | 2026-12-25 | `36` | `35 / 36` (`97.2%`) | `0` | `0` | `privacy_ok=True`; case 27 safely refused as `not_yet_supported` |

## 2. Live smoke harness (`studies/grocer/smoke.mjs`, `2026-12-27`–`2026-12-28`)

10 representative cases covering read, write, Hinglish, safety (`write_blocked`), and help intents across `v11-d7a5681` and `v12-2f543f4` (`20` execution calls, `0` judge calls, `groq/openai/gpt-oss-120b`, paced at `12s`–`25s` to stay within Groq's `8,000 TPM` and rolling `100 RPD` caps):

| Bundle | Passed | Cases |
|---|---:|---|
| `v11-d7a5681.bundle.json` | **`10 / 10`** | `06`, `09`, `10`, `19`, `20`, `23`, `25`, `28`, `32`, `36` |
| `v12-2f543f4.bundle.json` | **`10 / 10`** | `06`, `09`, `10`, `19`, `20`, `23`, `25`, `28`, `32`, `36` |

Offline harness tests verified with `node --test studies/grocer/smoke.test.mjs` (`4/4` passed).

## 3. Optional repeat-N CLI runs

The fresh `.gitforprompts/bundles.db` already contains all 12 versions (`v01-0ed6eab`–`v12-2f543f4`) and 36 cases split `--seed 42` (`18 dev`, `18 held_out`). Repeat-N `compare`, `bisect`, and `judge-check` can be run inside it whenever desired within Groq's rolling 24h `100 RPD` cap.
