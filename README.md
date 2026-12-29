<p align="center">
  <img src="public/icon.svg" alt="Git for Prompts logo" width="80" height="80">
</p>

<h1 align="center">Git for Prompts</h1>

<p align="center"><b>Prompt version control, repeat evaluations, judge calibration, and regression bisect.</b></p>

<p align="center">
  <a href="https://gitforprompts.vercel.app"><img src="https://img.shields.io/badge/Demo-gitforprompts.vercel.app-000?style=flat-square" alt="Demo"></a>
  <img src="https://img.shields.io/badge/License-MIT-brightgreen?style=flat-square" alt="License MIT">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js%2016-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/React%2019-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Drizzle-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle">
  <img src="https://img.shields.io/badge/Clerk-6C47FF?style=flat-square&logo=clerk&logoColor=white" alt="Clerk">
  <img src="https://img.shields.io/badge/Groq-F55036?style=flat-square" alt="Groq">
  <img src="https://img.shields.io/badge/OpenRouter-6566F1?style=flat-square&logo=openrouter&logoColor=white" alt="OpenRouter">
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest">
  <img src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright">
</p>

## Architecture

<p align="center">
  <img src="docs/architecture.svg?v=1" alt="Git for Prompts architecture flow" width="100%">
</p>

## What it does

- **Immutable prompt bundles:** Stores system prompt, user template, model config, and output format together with word-level and side-by-side diffs.
- **Repeat-N evaluations:** Runs each case multiple times, isolates provider errors from failures, and marks runs above 10% errors as `UNRELIABLE`.
- **Statistical comparisons:** Paired bootstrap (2,000 resamples, 95% CI) returning `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- **Judge calibration:** Raw agreement, Cohen's kappa, and order-swap flip rates on blind-labelled outputs, with a 50/50 `held_out` split.
- **Regression bisect:** Binary-searches `dev` history with the same bootstrap verdict and prints the culprit word diff.
- **Cost & latency tracking:** Logs token counts and elapsed duration on every attempt.

## Case study

The [Grocer router study](docs/f8-study.md) tracks 12 real prompt commits (`v01-0ed6eab`–`v12-2f543f4`) across 36 test cases in [studies/grocer/cases.json](studies/grocer/cases.json) (`35/36` passing, `0` unsafe actions).

## Docs

- [CLI guide](packages/cli/README.md) · [Core library](packages/core/README.md) · [Grocer smoke script](studies/grocer/README.md) · [E2E guide](e2e/README.md) · [Architecture](ARCHITECTURE.md) · [PRD](PRD.md) · [Design](DESIGN.md) · [Security](docs/api-security-matrix.md)

MIT © [Karan Wakhare](https://github.com/kwakhare5)
