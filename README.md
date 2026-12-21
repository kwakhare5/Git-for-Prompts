<p align="center">
  <img src="public/icon.svg" alt="Git for Prompts logo" width="64" height="64">
</p>

<h1 align="center">Git for Prompts</h1>

<p align="center">Prompt version control, repeat evaluations, judge calibration, and regression bisect.</p>

- **Demo:** https://gitforprompts.vercel.app *(portfolio & engineering demo, not a public SaaS)*
- **License:** MIT

## What it does

- **Immutable prompt bundles:** Stores system prompt, user template, model config, and output format together with word-level and side-by-side diffs.
- **Repeat-N evaluations:** Runs each case multiple times, isolates provider errors from failures, and marks runs above 10% errors as `UNRELIABLE`.
- **Statistical comparisons:** Paired bootstrap (2,000 resamples, 95% CI) returning `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- **Judge calibration:** Raw agreement, Cohen's kappa, and order-swap flip rates on blind-labelled outputs, with a 50/50 `held_out` split.
- **Regression bisect:** Binary-searches `dev` history with the same bootstrap verdict and prints the culprit word diff.
- **Cost & latency tracking:** Logs token counts and elapsed duration on every attempt.

## Architecture

<p align="center">
  <img src="docs/architecture.svg?v=1" alt="Git for Prompts architecture flow" width="100%">
</p>

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 6 · Tailwind CSS v4 · Monaco Editor · `@gfp/core` · `gitforprompts` CLI (`sql.js` SQLite) · PostgreSQL 16 + Drizzle ORM · Clerk · Groq / OpenRouter / Ollama · Vitest · Playwright.

## Case study

The [Grocer router study](docs/f8-study.md) tracks 10 real prompt commits (`v1`–`v10`, with a planted regression in `v9`) across 100 cases in [studies/grocer/cases.json](studies/grocer/cases.json).

## Docs

- [CLI guide](packages/cli/README.md) · [Grocer smoke script](studies/grocer/README.md) · [E2E guide](e2e/README.md) · [Architecture](ARCHITECTURE.md)

MIT © [Karan Wakhare](https://github.com/kwakhare5)
