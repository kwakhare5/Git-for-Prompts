# gitforprompts

Local-first prompt version control and statistical evaluation CLI backed by `sql.js` SQLite (`.gitforprompts/bundles.db`).

[![npm version](https://img.shields.io/npm/v/gitforprompts?color=blue)](https://www.npmjs.com/package/gitforprompts)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

## Quickstart

Use Node.js 22.13 or later and pnpm 11.20.0. From the repository root, build both workspace packages (`pnpm --filter @gfp/core build` and `pnpm --filter gitforprompts build`). Replace `gitforprompts` below with `node packages/cli/dist/index.js` when running directly from source.

```bash
gitforprompts init

gitforprompts add system-prompt "You are a senior TypeScript architect."
gitforprompts add system-prompt "You are a senior TypeScript architect. Answer in three concise bullets."

gitforprompts history system-prompt
gitforprompts diff system-prompt 1 2

gitforprompts test-import system-prompt cases.json
gitforprompts split system-prompt --seed 42
gitforprompts run system-prompt -n 5 --split dev
gitforprompts compare system-prompt 1 2 -n 5 --split dev
gitforprompts label system-prompt
gitforprompts judge-check system-prompt
gitforprompts bisect system-prompt 1 2 -n 5
```

## Local database and writer lock

Read commands use the last saved SQLite snapshot while a write is running. Only one writer can run per project, and abandoned locks from exited processes are cleared automatically. If the OS reuses a dead writer's PID, confirm no `gitforprompts` process is running, rename the exact `bundles.db.writer-<pid>-<uuid>.lock` file printed in the error by appending `.abandoned`, and retry.

## Evaluation rules

Run, Compare, and Bisect print resolved execution and judge models plus estimated call counts before running. Override models with `--provider` / `--model` and `--judge-provider` / `--judge-model`. Compare and Bisect require identical execution and judge models across compared versions.

Reruns reuse compatible successful attempts and only fill missing or failed work unless `--fresh` is passed. Compare requires at least 10 paired cases and 90% coverage for a decisive verdict, and marks runs above 10% errors as `UNRELIABLE`.

## Commands

| Command | Description |
|---|---|
| `gitforprompts init` | Initialize `.gitforprompts/` with local SQLite storage |
| `gitforprompts add <name> [content]` | Save a version from inline text, a text file, or a JSON bundle |
| `gitforprompts list` | List tracked prompts |
| `gitforprompts history <name>` | Show saved version numbers, timestamps, and commit messages |
| `gitforprompts diff <name> <v1> <v2>` | Show field diffs and word-level text diffs |
| `gitforprompts test-add <name> --input <text> --criteria <text>` | Add an evaluation test case |
| `gitforprompts test-import <name> <file>` | Bulk import test cases from JSON or CSV |
| `gitforprompts split <name>` | Split test cases 50/50 into `dev` and `held_out` |
| `gitforprompts run <name>` | Run repeat-N evaluations on `dev` or `held_out` |
| `gitforprompts compare <name> <vA> <vB>` | Compare two versions with paired bootstrap and exit nonzero on `WORSE` or `UNRELIABLE` |
| `gitforprompts label <name> [version]` | Label saved outputs blind (`p/f/s/q`) |
| `gitforprompts judge-check <name>` | Measure judge raw agreement, Cohen's kappa, and order-swap flip rate |
| `gitforprompts bisect <name> <goodV> <badV>` | Binary-search prompt history to isolate regressions |

## Links

- Web studio: [https://gitforprompts.vercel.app](https://gitforprompts.vercel.app)
- GitHub repository: [https://github.com/kwakhare5/git-for-prompts](https://github.com/kwakhare5/git-for-prompts)
- Root documentation: [README.md](https://github.com/kwakhare5/git-for-prompts#readme)
