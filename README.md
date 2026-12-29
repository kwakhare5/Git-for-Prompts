<p align="center">
  <img src="public/icon.svg" alt="Git for Prompts logo" width="80" height="80">
</p>

<h1 align="center">Git for Prompts</h1>

<p align="center"><b>Save prompt versions, repeat tests, compare changes, check the AI grader, and find what broke.</b></p>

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

```mermaid
flowchart LR
  P["Prompt + Tests"] --> W["Web Studio (Next.js)"]
  P --> C["CLI (SQLite)"]
  W --> E["@gfp/core"]
  C --> E
  E --> R["Run · Compare · Grade · Bisect"]
  R --> D["Postgres / SQLite"]
```

## What it does

- **Saved versions & diffs:** Keeps prompt text, variables, model settings, and output format together with word-level diffs.
- **Repeat tests:** Runs each test multiple times, separates API errors from real failures, and flags runs with over 10% errors as `UNRELIABLE`.
- **Fair comparisons:** Compares two versions on the same tests and returns `BETTER`, `WORSE`, `CAN'T TELL`, or `UNRELIABLE`.
- **Grader check:** Checks if the AI grader agrees with your blind labels and stays consistent when answer order swaps, with a 50/50 dev / final split.
- **Find what broke:** Searches version history to spot the exact edit that hurt pass rate and shows the word diff.
- **Tokens & speed:** Saves token counts and run time on every test attempt.

## Case study

The [Grocer router study](docs/f8-study.md) tracks 12 real prompt commits (`v01-0ed6eab` to `v12-2f543f4`) across 36 test cases in [studies/grocer/cases.json](studies/grocer/cases.json) (`35/36` passing, `0` unsafe actions).

## Docs

- [CLI guide](packages/cli/README.md) · [Core library](packages/core/README.md) · [Grocer smoke script](studies/grocer/README.md) · [E2E guide](e2e/README.md) · [Architecture](ARCHITECTURE.md) · [PRD](PRD.md) · [Design](DESIGN.md) · [Security](docs/api-security-matrix.md)

MIT © [Karan Wakhare](https://github.com/kwakhare5)
