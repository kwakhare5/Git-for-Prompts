import {
  DEFAULT_RUNS_PER_CASE,
  formatCostDuration,
  planAttemptBackfill,
  summarizeAttempts,
} from '@gfp/core';
import { getDbPath, loadConfig } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';
import {
  formatSplitLabel,
  parsePositiveIntFlag,
  parseSplitFlag,
  parseVersionFlag,
  printEvalPlan,
  printHeldOutWarning,
  printRemainingRuns,
  runPlannedVersionAttempts,
} from '../eval-helpers.js';
import {
  resolveExecAndJudgeProviders,
  type ProviderFlags,
} from '../providers.js';

interface RunOptions extends ProviderFlags {
  runs?: string | number;
  version?: string | number;
  split?: string;
  concurrency?: string | number;
  fresh?: boolean;
}

export async function cmdRun(name: string, options: RunOptions = {}): Promise<void> {
  if (!name) {
    console.error('\x1b[31mError:\x1b[0m Prompt name is required. Usage: gitforprompts run <name>');
    process.exitCode = 1;
    return;
  }

  const runsPerCase = parsePositiveIntFlag(options.runs, DEFAULT_RUNS_PER_CASE);
  if (runsPerCase === null) {
    console.error('\x1b[31mError:\x1b[0m --runs must be a positive integer.');
    process.exitCode = 1;
    return;
  }

  const split = parseSplitFlag(options.split);
  if (split === null) {
    console.error('\x1b[31mError:\x1b[0m --split must be "dev" or "held-out".');
    process.exitCode = 1;
    return;
  }

  let concurrency: number | undefined;
  if (options.concurrency !== undefined) {
    const parsedConcurrency = parsePositiveIntFlag(options.concurrency);
    if (parsedConcurrency === null) {
      console.error('\x1b[31mError:\x1b[0m --concurrency must be a positive integer.');
      process.exitCode = 1;
      return;
    }
    concurrency = parsedConcurrency;
  }

  let targetVersionNum: number | undefined;
  if (options.version !== undefined) {
    const parsedVer = parseVersionFlag(options.version);
    if (parsedVer === null) {
      console.error('\x1b[31mError:\x1b[0m --version must be a positive integer (e.g., 1 or v1).');
      process.exitCode = 1;
      return;
    }
    targetVersionNum = parsedVer;
  }

  const dbPath = getDbPath();
  const adapter = await createSqliteAdapter(dbPath, 'write');

  try {
    const prompt = await adapter.getPromptByName(name);
    if (!prompt) {
      console.error(
        `\x1b[31mError:\x1b[0m Prompt "${name}" not found. Run: gitforprompts add ${name} [content]`
      );
      process.exitCode = 1;
      return;
    }

    const version =
      targetVersionNum !== undefined
        ? await adapter.getVersionByNumber(prompt.id, targetVersionNum)
        : await adapter.getLatestVersion(prompt.id);

    if (!version) {
      const detail =
        targetVersionNum !== undefined
          ? `Version v${targetVersionNum} not found for "${name}".`
          : `No versions found for "${name}".`;
      console.error(`\x1b[31mError:\x1b[0m ${detail}`);
      process.exitCode = 1;
      return;
    }

    const testCases = await adapter.listTestCases(prompt.id, split);
    if (testCases.length === 0) {
      console.error(
        `\x1b[31mError:\x1b[0m No ${formatSplitLabel(split)} test cases found for "${name}".`
      );
      process.exitCode = 1;
      return;
    }

    const resolved = resolveExecAndJudgeProviders(options, loadConfig(), version.bundle);
    const existing = await adapter.listAttempts(version.id);
    const plan = planAttemptBackfill(existing, testCases, runsPerCase, options.fresh, resolved.models);
    console.log(
      `\x1b[1m${name}\x1b[0m v${version.versionNumber} (${formatSplitLabel(split)}, ${runsPerCase} run(s)/case)`
    );
    printEvalPlan(resolved, plan.totalRuns);

    const { attempts, remainingRuns, quotaError } = await runPlannedVersionAttempts({
      adapter, version, plan, resolved, concurrency,
    });
    const summary = summarizeAttempts(version.id, testCases, attempts, runsPerCase);

    if (split === 'held_out') {
      await adapter.insertHeldOutRun({
        promptId: prompt.id,
        versionId: version.id,
        compareReportId: null,
      });
      const heldOutRuns = await adapter.listHeldOutRuns(prompt.id);
      if (heldOutRuns.length > 1) printHeldOutWarning(name, heldOutRuns.length);
    }

    printRemainingRuns(remainingRuns, quotaError);

    for (const c of summary.cases) {
      const valid = c.passed + c.failed;
      const pct = c.passRate !== null ? `${(c.passRate * 100).toFixed(0)}%` : 'unknown';
      const errSuffix = c.errors > 0 ? `, \x1b[33m${c.errors} error(s)\x1b[0m` : '';
      const passLabel = `${c.passed}/${runsPerCase} passed`;
      const validNote = c.errors > 0 && valid > 0 ? ` (${pct} of ${valid} valid)` : ` (${pct})`;
      console.log(`  ${c.testCaseName}: ${passLabel}${validNote}${errSuffix}`);
    }

    console.log('');
    const validTotal = summary.passedCount + summary.failedCount;
    const overallText =
      summary.passRate !== null
        ? `${(summary.passRate * 100).toFixed(1)}% (${summary.passedCount}/${validTotal})`
        : 'unknown (all attempts errored)';
    console.log(`Pass rate: ${overallText}`);

    if (summary.errorCount > 0) {
      console.log(
        `\x1b[33m${summary.errorCount} of ${summary.totalAttempts} attempts errored\x1b[0m`
      );
    }

    if (summary.unreliable) {
      console.log('\x1b[33mUNRELIABLE (>10% errors)\x1b[0m');
      process.exitCode = 1;
    }

    console.log(
      formatCostDuration({
        tokensIn: summary.totalTokensIn,
        tokensOut: summary.totalTokensOut,
        tokensInPartial: summary.tokensInPartial,
        tokensOutPartial: summary.tokensOutPartial,
        durationMs: summary.totalDurationMs,
      })
    );
  } catch (err) {
    console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  } finally {
    adapter.close();
  }
}
