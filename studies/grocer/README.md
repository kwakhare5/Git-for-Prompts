# Grocer dev smoke check

Use this check for quick feedback on routing and JSON during prompt edits. It runs each of ten saved dev cases once per bundle. The saved split assigns cases 02, 11, 20, 23, 27, 29, 30, 32, 37, and 39 to dev.

From the repository root, install the workspace dependencies, build the shared core, and preview the run.

```powershell
pnpm install
pnpm --filter @gfp/core build
node studies/grocer/smoke.mjs studies/grocer/versions/v08-2baa506.bundle.json studies/grocer/versions/v09-planted-regression.bundle.json
```

The preview shows the provider and model saved in each bundle and the call budget. Two bundles take 20 execution calls and zero model judge calls.

When ready to spend that provider quota, set `GROQ_API_KEY` or `OPENROUTER_API_KEY` in the environment for the provider saved in the bundle and add `--run`.

```powershell
node studies/grocer/smoke.mjs --run studies/grocer/versions/v08-2baa506.bundle.json studies/grocer/versions/v09-planted-regression.bundle.json
```

On a narrow per-minute quota, space requests with `--interval-ms 25000`. If a batch stops, pass `--skip-calls N` with the number of calls already attempted, including the error that stopped it. Keep the same bundle order. The preview shows the remaining budget for that suffix.

Each case passes when the response is a JSON object whose `capability` matches the saved expected capability. The check covers JSON parsing and routing. It reports malformed JSON, missing or invalid capability fields, and wrong routes by case. Any failure gives the command a nonzero exit status. On a provider error, the command stops and reports how many requests remain.

Smoke results stay in the terminal. For formal repeat-N comparisons and held-out results, see the [F8 study report](../../docs/f8-study.md).

The [archived review sheet](archive/review_sheet.json) is a historical unlabeled export. It is not a human calibration sample.

Run the offline tests with `node --test studies/grocer/smoke.test.mjs` after building the shared core.
