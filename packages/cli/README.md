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

## Evaluation evidence

Configure the execution model and judge through the saved bundle, environment, or CLI overrides. Compare and Bisect reuse compatible successful attempts and retry failed or missing work. Pin the same models across the versions you compare. Compare needs at least 10 paired cases and 90% coverage to return a decisive verdict. Keep held-out runs for the final check. Judge calibration uses labels you assign to saved outputs.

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
