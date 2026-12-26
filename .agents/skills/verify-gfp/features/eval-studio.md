# Eval studio

## Sub-features
- **4. Tests** (`/tests`): add/import test cases, deterministic 50/50 `dev` / `held_out` split, repeat-N streaming eval runs (`POST /api/evals/run`).
- **5. Compare** (`/compare`): paired case-level bootstrap comparison (2,000 resamples, 95% CI) returning `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE` (`POST /api/evals/compare`).
- **6. Judge Check** (`/judge-check`): blind output labeling deck (`label-outputs-deck.tsx`), Cohen's kappa gauge (`KappaGauge`), and order-swap flip rate (`POST /api/evals/judge-check`).
- **7. Bisect** (`/bisect`): binary search across `dev` history with bootstrap verdicts and culprit word diff (`POST /api/evals/bisect`).
- Per-prompt `evaluation_leases` fencing overlapping runs and saving completed attempts for resume.

## How to get to it (user POV)
- Open a prompt and navigate tabs `4. Tests`, `5. Compare`, `6. Judge Check`, and `7. Bisect` in `PromptSubnav`.

## Driving it with Playwright & Vitest
- Browser navigation & test-case split: `pnpm exec playwright test --config playwright.prod.config.ts e2e/evals.spec.ts`.
- Lease overlap, abort/cancel resume, quota handling, and blind-labeling integrity: `pnpm test` (`src/lib/__tests__/eval-resume.test.ts`, `src/lib/__tests__/judge-check.test.tsx`).

## Gotchas
- Live eval calls consume provider quota (`GROQ_API_KEY` / `OPENROUTER_API_KEY`); Groq free tier is capped at a rolling 24h `100 RPD`. Do not trigger live runs without user approval.
- `Judge Check` intentionally hides original AI judgments in the labeling studio (`src/lib/__tests__/judge-check.test.tsx`).
- `stream-ndjson.ts` treats `type: 'error'` NDJSON events as terminal errors; non-JSON HTTP error bodies fall back to HTTP status text.
