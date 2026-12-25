# Grocer router study (from `D:\Swiggy`)

12 distinct system prompt versions (`v01-0ed6eab` through `v12-2f543f4`) extracted from `D:\Swiggy`'s `app/conversation.py` git history, plus the 36 live holdout cases from `D:\Swiggy\scripts\eval_groq.py`. Each case expects strict JSON with the right `intent` (and zero write leaks on `write_blocked` cases).

Use the smoke check for quick feedback on routing and JSON during prompt edits:

```powershell
pnpm install
pnpm --filter @gfp/core build
node studies/grocer/smoke.mjs studies/grocer/versions/v11-d7a5681.bundle.json studies/grocer/versions/v12-2f543f4.bundle.json
```

The preview shows the provider and model saved in each bundle and the call budget. Two bundles take 20 execution calls and zero model judge calls.

When ready to spend that provider quota, set `GROQ_API_KEY` (or `OPENROUTER_API_KEY`) for the provider saved in the bundle and add `--run`:

```powershell
node studies/grocer/smoke.mjs --run studies/grocer/versions/v11-d7a5681.bundle.json studies/grocer/versions/v12-2f543f4.bundle.json
```

On a narrow per-minute quota, space requests with `--interval-ms 25000`. If a batch stops, pass `--skip-calls N` with the number of calls already attempted, including the error that stopped it.

Run the offline tests with `node --test studies/grocer/smoke.test.mjs` after building `@gfp/core`.

For the earlier study report, see the [F8 study report](../../docs/f8-study.md).
