# gitforprompts

The local-first prompt package manager & version control system for AI engineering.

[![npm version](https://img.shields.io/npm/v/gitforprompts?color=blue)](https://www.npmjs.com/package/gitforprompts)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)

**Git for Prompts** brings Git-like version control, side-by-side diffing, and automated multi-model evals directly to your terminal. It stores prompt versions entirely offline in an embedded SQLite database (`.gitforprompts/`) powered by WebAssembly (`sql.js`).

---

## Quickstart

Run with zero install via `npx`:

```bash
# Initialize a local prompt repository (.gitforprompts/)
npx gitforprompts init

# Track a prompt bundle inline or interactively
gitforprompts add system-prompt "You are a senior TypeScript architect."
gitforprompts add system-prompt "You are a senior TypeScript architect. Answer in three concise bullets."

# View version history
gitforprompts history system-prompt

# Diff versions side-by-side
gitforprompts diff system-prompt 1 2

# Import your cases.json, split 50/50 dev/held-out, and run repeat-N evals
gitforprompts test-import system-prompt cases.json
gitforprompts split system-prompt --seed 42
gitforprompts run system-prompt -n 5 --split dev
gitforprompts compare system-prompt 1 2 -n 5 --split dev
gitforprompts label system-prompt
gitforprompts judge-check system-prompt
gitforprompts bisect system-prompt 1 2 -n 5

# Connect and sync with the Cloud Dashboard
gitforprompts auth gfp_live_your_api_key
gitforprompts push system-prompt
gitforprompts pull system-prompt
```

---

## Local database

Read commands can use the last saved SQLite snapshot while a write is in progress. The CLI admits one writer per project and clears abandoned locks when their recorded process IDs are no longer active.

If the operating system has reused a writer's process ID, its abandoned lock can still report the project as busy. Pause any jobs that could start CLI commands, and confirm that all gitforprompts writers for the project have exited. Then rename only the exact `bundles.db.writer-<pid>-<uuid>.lock` file printed in the error by appending `.abandoned`, and retry. Moving a live writer's lock can cause data loss.

## Evaluation evidence

Run, Compare, and Bisect print the execution and judge settings and estimate new calls. Pass `--provider` and `--model` to override the saved execution settings. Set a separate judge with `--judge-provider` and `--judge-model`. Compare and Bisect require the same resolved models across versions.

Rerun the same command after quota resets. It reuses compatible successful attempts and fills failed or missing work. Use `--fresh` to intentionally start a new batch. Earlier attempts stay in history.

Compare requires at least 10 paired cases and 90% coverage for a decisive verdict. Save held-out cases for the final check. Judge calibration uses labels you assign to saved outputs.

## Commands

| Command | Description |
|---|---|
| `gitforprompts init` | Initialize a `.gitforprompts/` directory with local SQLite database |
| `gitforprompts add <name> [content]` | Track or update a prompt bundle (inline or interactive editor) |
| `gitforprompts list` | List all tracked prompt bundles and their latest versions |
| `gitforprompts history <name>` | Show commit history, hashes, and change logs |
| `gitforprompts diff <name> <v1> <v2>` | Compare two versions side-by-side |
| `gitforprompts test-add <name>` | Add an eval test case with variables and assertions |
| `gitforprompts test-import <name> <file>` | Bulk import test cases from JSON or CSV |
| `gitforprompts split <name>` | Split test cases 50/50 into `dev` and `held_out` |
| `gitforprompts run <name>` | Run repeat-N evaluations against dev or held-out cases |
| `gitforprompts compare <name> <vA> <vB>` | Bootstrap statistical comparison between two versions |
| `gitforprompts label <name> [version]` | Interactive human pass/fail/skip labeling (`p/f/s/q`) |
| `gitforprompts judge-check <name>` | Measure judge agreement (Cohen's Kappa) and flip rates |
| `gitforprompts bisect <name> <goodV> <badV>` | Binary-search prompt history to isolate regressions |
| `gitforprompts auth <api-key>` | Save API key for cloud synchronization |
| `gitforprompts push <name>` | Push local prompt bundle to the cloud platform |
| `gitforprompts pull <name>` | Pull cloud prompt to local SQLite repository |

---

## Global Installation

```bash
npm install -g gitforprompts
```

---

## Links

- **Web Platform & Dashboard:** [https://gitforprompts.vercel.app](https://gitforprompts.vercel.app)
- **GitHub Repository:** [https://github.com/kwakhare5/git-for-prompts](https://github.com/kwakhare5/git-for-prompts)
- **Documentation:** [README.md](https://github.com/kwakhare5/git-for-prompts#readme)
