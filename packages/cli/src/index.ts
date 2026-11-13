#!/usr/bin/env node
/**
 * gitforprompts — Git for Prompts CLI
 *
 * The local-first prompt package manager.
 * Version, diff, and evaluate your prompt bundles entirely offline.
 *
 * Commands:
 *   gitforprompts init                           Initialize .gitforprompts project
 *   gitforprompts add <name> [options]           Add/update a prompt bundle
 *   gitforprompts list                           List all local prompt bundles
 *   gitforprompts history <name>                 Show version history
 *   gitforprompts diff <name> <v1> <v2>          Compare two versions
 *   gitforprompts test-add <name> [options]      Add a test case to a prompt
 *   gitforprompts test-import <name> <file>      Bulk import test cases (JSON/CSV)
 *   gitforprompts split <name>                   Split test cases 50/50 dev/held-out
 *   gitforprompts run <name> [options]           Run repeat-N evals locally
 *   gitforprompts compare <name> <vA> <vB>       Bootstrap verdict between two versions
 *   gitforprompts label <name> [version]         Interactive human labeling (p/f/s/q)
 *   gitforprompts judge-check <name>             Measure judge Kappa & flip rates
 *   gitforprompts bisect <name> <goodV> <badV>   Isolate the edit that caused a regression
 *   gitforprompts auth <api-key>                 Save API key for cloud sync
 *   gitforprompts push <name>                    Sync local → cloud
 *   gitforprompts pull <name>                    Sync cloud → local
 */

import { Command } from 'commander';
import { cmdInit } from './commands/init.js';
import { cmdAdd } from './commands/add.js';
import { cmdList } from './commands/list.js';
import { cmdHistory } from './commands/history.js';
import { cmdDiff } from './commands/diff.js';
import { cmdAuth } from './commands/auth.js';
import { cmdPush } from './commands/push.js';
import { cmdPull } from './commands/pull.js';
import { cmdTestAdd } from './commands/test-add.js';
import { cmdTestImport } from './commands/test-import.js';
import { cmdSplit } from './commands/split.js';
import { cmdRun } from './commands/run.js';
import { cmdCompare } from './commands/compare.js';
import { cmdLabel } from './commands/label.js';
import { cmdJudgeCheck } from './commands/judge-check.js';
import { cmdBisect } from './commands/bisect.js';
import { ProjectWriterBusyError } from './db/writer-lock.js';

const program = new Command();

program
  .name('gitforprompts')
  .description('Git for Prompts — the local-first prompt package manager')
  .version('1.0.0');

// ─── init ────────────────────────────────────────────────────────────────────

program
  .command('init')
  .description('Initialize a gitforprompts project with local SQLite storage')
  .action(async () => {
    await cmdInit();
  });

// ─── add ─────────────────────────────────────────────────────────────────────

program
  .command('add')
  .argument('<name>', 'Prompt name')
  .argument('[content]', 'Inline prompt content')
  .description('Add or update a prompt bundle')
  .option('-f, --file <path>', 'Read prompt content from a text file')
  .option('-c, --content <text>', 'Inline prompt content')
  .option('-b, --bundle <path>', 'Read full bundle from a JSON file')
  .option('-m, --message <msg>', 'Commit message for this version')
  .action(async (name: string, contentArg: string | undefined, options) => {
    if (contentArg && !options.content) {
      options.content = contentArg;
    }
    await cmdAdd(name, options);
  });

// ─── list ────────────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List all locally saved prompt bundles')
  .action(async () => {
    await cmdList();
  });

// ─── history ─────────────────────────────────────────────────────────────────

program
  .command('history')
  .argument('<name>', 'Prompt name')
  .description('Show version history for a prompt')
  .action(async (name: string) => {
    await cmdHistory(name);
  });

// ─── diff ────────────────────────────────────────────────────────────────────

program
  .command('diff')
  .argument('<name>', 'Prompt name')
  .argument('<v1>', 'First version number')
  .argument('<v2>', 'Second version number')
  .description('Compare two versions of a prompt')
  .action(async (name: string, v1: string, v2: string) => {
    await cmdDiff(name, v1, v2);
  });

// ─── auth ────────────────────────────────────────────────────────────────────

program
  .command('auth')
  .argument('<api-key>', 'Your API key (starting with gfp_live_*)')
  .description('Save API key for cloud sync (gitforprompts push/pull)')
  .option('-u, --url <base>', 'Custom base URL for the cloud API')
  .action((apiKey: string, options) => {
    cmdAuth(apiKey, options);
  });

// ─── test-add ────────────────────────────────────────────────────────────────

program
  .command('test-add')
  .argument('<name>', 'Prompt name')
  .description('Add a test case to a local prompt (enables gitforprompts run)')
  .option('-n, --test-name <name>', 'Test case name')
  .option('-i, --input <text>', 'Input text to send to the prompt')
  .option('-c, --criteria <text>', 'Expected criteria the output should meet')
  .action(async (name: string, options) => {
    await cmdTestAdd(name, options);
  });

// ─── test-import ─────────────────────────────────────────────────────────────

program
  .command('test-import')
  .argument('<name>', 'Prompt name')
  .argument('<file>', 'Path to JSON or CSV test-case file')
  .description('Bulk import test cases from JSON or CSV into the dev split')
  .option('--format <format>', 'Force input format (json or csv)')
  .action(async (name: string, file: string, options) => {
    await cmdTestImport(name, file, options);
  });

// ─── split ───────────────────────────────────────────────────────────────────

program
  .command('split')
  .argument('<name>', 'Prompt name')
  .description('Randomly assign test cases 50/50 into dev and held-out splits once')
  .option('--seed <seed>', 'Deterministic PRNG seed')
  .option('--force', 'Re-split even if held-out assignments already exist')
  .action(async (name: string, options) => {
    await cmdSplit(name, options);
  });

// ─── run ─────────────────────────────────────────────────────────────────────

program
  .command('run')
  .argument('<name>', 'Prompt name')
  .description('Run repeat-N evaluation tests locally')
  .option('-n, --runs <number>', 'Runs per test case (default: 5)')
  .option('-v, --version <number>', 'Version number to evaluate (default: latest)')
  .option('--fresh', 'Start new attempts instead of resuming stored work')
  .option('--split <split>', 'Test split to run: dev or held-out (default: dev)')
  .option('--provider <provider>', 'Execution provider: groq, openrouter, or ollama')
  .option('--model <model>', 'Execution model override')
  .option('--api-key <key>', 'Execution provider API key')
  .option('--judge-provider <provider>', 'Judge provider: groq, openrouter, or ollama')
  .option('--judge-model <model>', 'Judge model override')
  .option('--judge-api-key <key>', 'Judge provider API key')
  .option('--concurrency <number>', 'Max concurrent test evaluations')
  .action(async (name: string, options) => {
    await cmdRun(name, options);
  });

// ─── compare ─────────────────────────────────────────────────────────────────

program
  .command('compare')
  .argument('<name>', 'Prompt name')
  .argument('<vA>', 'Baseline version number')
  .argument('<vB>', 'Candidate version number')
  .description('Compare two versions using paired case-level bootstrap resampling')
  .option('-n, --runs <number>', 'Runs per test case (default: 5)')
  .option('--split <split>', 'Test split to compare: dev or held-out (default: dev)')
  .option('--fresh', 'Force fresh evaluation runs even if stored attempts exist')
  .option('--provider <provider>', 'Execution provider: groq, openrouter, or ollama')
  .option('--model <model>', 'Execution model override')
  .option('--api-key <key>', 'Execution provider API key')
  .option('--judge-provider <provider>', 'Judge provider: groq, openrouter, or ollama')
  .option('--judge-model <model>', 'Judge model override')
  .option('--judge-api-key <key>', 'Judge provider API key')
  .option('--concurrency <number>', 'Max concurrent test evaluations')
  .action(async (name: string, vA: string, vB: string, options) => {
    await cmdCompare(name, vA, vB, options);
  });

// ─── label ───────────────────────────────────────────────────────────────────

program
  .command('label')
  .argument('<name>', 'Prompt name')
  .argument('[version]', 'Optional version number to filter saved outputs')
  .description('Interactively label saved model outputs as pass/fail (p/f/s/q)')
  .action(async (name: string, version?: string) => {
    await cmdLabel(name, version);
  });

// ─── judge-check ─────────────────────────────────────────────────────────────

program
  .command('judge-check')
  .argument('<name>', 'Prompt name')
  .description('Check AI judge agreement (Cohen\'s Kappa) and flip rates against human labels')
  .option('--provider <provider>', 'Fallback provider if --judge-provider is omitted')
  .option('--model <model>', 'Fallback model if --judge-model is omitted')
  .option('--api-key <key>', 'Fallback API key if --judge-api-key is omitted')
  .option('--judge-provider <provider>', 'Judge provider: groq, openrouter, or ollama')
  .option('--judge-model <model>', 'Judge model override')
  .option('--judge-api-key <key>', 'Judge provider API key')
  .action(async (name: string, options) => {
    await cmdJudgeCheck(name, options);
  });

// ─── bisect ──────────────────────────────────────────────────────────────────

program
  .command('bisect')
  .argument('<name>', 'Prompt name')
  .argument('<goodV>', 'Known-good version number')
  .argument('<badV>', 'Known-bad version number')
  .description('Binary-search version history on dev to isolate the bad prompt edit')
  .option('-n, --runs <number>', 'Runs per test case (default: 5)')
  .option('--fresh', 'Force fresh evaluation runs instead of reusing stored attempts')
  .option('--provider <provider>', 'Execution provider: groq, openrouter, or ollama')
  .option('--model <model>', 'Execution model override')
  .option('--api-key <key>', 'Execution provider API key')
  .option('--judge-provider <provider>', 'Judge provider: groq, openrouter, or ollama')
  .option('--judge-model <model>', 'Judge model override')
  .option('--judge-api-key <key>', 'Judge provider API key')
  .option('--concurrency <number>', 'Max concurrent test evaluations')
  .action(async (name: string, goodV: string, badV: string, options) => {
    await cmdBisect(name, goodV, badV, options);
  });

// ─── push / pull ─────────────────────────────────────────────────────────────

program
  .command('push')
  .argument('<name>', 'Prompt name')
  .description('Sync latest local bundle to cloud')
  .option('--cloud-id <id>', 'Target a specific cloud prompt ID (bypasses name lookup)')
  .option('-m, --message <msg>', 'Override commit message for this push')
  .action(async (name: string, options) => {
    await cmdPush(name, options);
  });

program
  .command('pull')
  .argument('<name>', 'Prompt name')
  .description('Sync latest cloud version to local')
  .option('--cloud-id <id>', 'Target a specific cloud prompt ID (bypasses name lookup)')
  .action(async (name: string, options) => {
    await cmdPull(name, options);
  });

// ─── parse ───────────────────────────────────────────────────────────────────

program.parseAsync().catch((error: unknown) => {
  if (!(error instanceof ProjectWriterBusyError)) throw error;
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
