/**
 * gitforprompts run — Run repeat-N evaluation on dev or held-out test cases.
 *
 * Also exports shared parsing, formatting, and attempt-backfill helpers used
 * by `compare` and `bisect`.
 */

import {
  DEFAULT_RUNS_PER_CASE,
  formatCostDuration,
  runEvaluation,
  type AIProvider,
  type Attempt,
  type CompareVerdict,
  type TestCase,
  type TestSplit,
  type Version,
} from '@gfp/core';
import { getDbPath, loadConfig } from '../config.js';
import { createSqliteAdapter, type SqliteStorageAdapter } from '../db/sqlite.js';
import {
  assertProviderCredentials,
  resolveExecAndJudgeProviders,
  type ProviderFlags,
  type ResolvedEvalProviders,
} from '../providers.js';

export interface RunOptions extends ProviderFlags {
  runs?: string | number;
  version?: string | number;
  split?: string;
  concurrency?: string | number;
}

export function parseSplitFlag(raw?: string): TestSplit | null {
  if (raw === undefined) return 'dev';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'dev') return 'dev';
  if (normalized === 'held-out' || normalized === 'held_out') return 'held_out';
  return null;
}

export function parsePositiveIntFlag(
  raw: string | number | undefined,
  defaultValue?: number
): number | null {
  if (raw === undefined) return defaultValue ?? null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1) return null;
  return num;
}

export function parseVersionFlag(raw: string | number): number | null {
  const cleaned = String(raw).trim().replace(/^v/i, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  return num >= 1 ? num : null;
}

export function formatSplitLabel(split: TestSplit): string {
  return split === 'held_out' ? 'held-out' : 'dev';
}

export function formatSignedPoints(value: number): string {
  const normalized = Math.abs(value) < 0.05 ? 0 : value;
  const sign = normalized > 0 ? '+' : '';
  return `${sign}${normalized.toFixed(1)}`;
}

export function formatVerdictText(verdict: CompareVerdict): string {
  return verdict === 'CANT_TELL' ? "CAN'T TELL" : verdict;
}

export function printHeldOutWarning(promptName: string, totalRuns: number): void {
  console.log(
    `\x1b[33mWarning:\x1b[0m held-out set for "${promptName}" has been run ${totalRuns} times and may be spoiled or overfit.`
  );
}

/**
 * Ensure `version` has at least `runsPerCase` attempts for every test case in
 * `splitCases`, or execute a full fresh `runsPerCase` batch when `fresh` is true.
 * Never overwrites existing attempts; offsets `runNumber` above existing max per case.
 */
export async function ensureVersionAttempts(params: {
  adapter: SqliteStorageAdapter;
  version: Version;
  splitCases: TestCase[];
  runsPerCase: number;
  concurrency?: number;
  fresh?: boolean;
  getProviders: () => { execProvider: AIProvider; judgeProvider: AIProvider };
}): Promise<{ attempts: Attempt[]; ranNew: boolean }> {
  const { adapter, version, splitCases, runsPerCase, concurrency, fresh = false, getProviders } =
    params;

  const existingAll = await adapter.listAttempts(version.id);
  const splitCaseIds = new Set(splitCases.map((tc) => tc.id));

  const existingByCase = new Map<string, Attempt[]>();
  const maxRunByCase = new Map<string, number>();

  for (const attempt of existingAll) {
    if (!splitCaseIds.has(attempt.testCaseId)) continue;
    const list = existingByCase.get(attempt.testCaseId) ?? [];
    list.push(attempt);
    existingByCase.set(attempt.testCaseId, list);
    const prevMax = maxRunByCase.get(attempt.testCaseId) ?? 0;
    if (attempt.runNumber > prevMax) {
      maxRunByCase.set(attempt.testCaseId, attempt.runNumber);
    }
  }

  const casesByNeededRuns = new Map<number, TestCase[]>();
  for (const tc of splitCases) {
    const have = existingByCase.get(tc.id)?.length ?? 0;
    const needed = fresh ? runsPerCase : Math.max(0, runsPerCase - have);
    if (needed > 0) {
      const group = casesByNeededRuns.get(needed) ?? [];
      group.push(tc);
      casesByNeededRuns.set(needed, group);
    }
  }

  if (casesByNeededRuns.size === 0) {
    return { attempts: existingAll, ranNew: false };
  }

  const { execProvider, judgeProvider } = getProviders();

  for (const [neededRuns, groupCases] of casesByNeededRuns.entries()) {
    const summary = await runEvaluation({
      versionId: version.id,
      bundle: version.bundle,
      content: version.content,
      testCases: groupCases,
      runsPerCase: neededRuns,
      concurrency,
      execProvider,
      judgeProvider,
    });

    const offsetAttempts = summary.attempts.map((attempt) => ({
      ...attempt,
      runNumber: (maxRunByCase.get(attempt.testCaseId) ?? 0) + attempt.runNumber,
    }));
    await adapter.insertAttempts(offsetAttempts);
  }

  const updatedAll = await adapter.listAttempts(version.id);
  return { attempts: updatedAll, ranNew: true };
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

  let resolved: ResolvedEvalProviders;
  try {
    resolved = resolveExecAndJudgeProviders(options, loadConfig());
    assertProviderCredentials(resolved.execSpec, 'execution');
    assertProviderCredentials(resolved.judgeSpec, 'judge');
  } catch (err) {
    console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
  }

  const dbPath = getDbPath();
  const adapter = await createSqliteAdapter(dbPath);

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

    if (split === 'held_out') {
      await adapter.listHeldOutRuns(prompt.id);
      await adapter.insertHeldOutRun({
        promptId: prompt.id,
        versionId: version.id,
        compareReportId: null,
      });
      const heldOutRuns = await adapter.listHeldOutRuns(prompt.id);
      if (heldOutRuns.length > 1) {
        printHeldOutWarning(name, heldOutRuns.length);
      }
    }

    const summary = await runEvaluation({
      versionId: version.id,
      bundle: version.bundle,
      content: version.content,
      testCases,
      runsPerCase,
      concurrency,
      execProvider: resolved.execProvider,
      judgeProvider: resolved.judgeProvider,
    });

    await adapter.insertAttempts(summary.attempts);

    console.log(
      `\x1b[1m${name}\x1b[0m v${version.versionNumber} (${formatSplitLabel(split)}, ${runsPerCase} run(s)/case)`
    );
    console.log(
      `  \x1b[90mExec: ${resolved.execSpec.providerName}/${resolved.execSpec.model} · Judge: ${resolved.judgeSpec.providerName}/${resolved.judgeSpec.model}\x1b[0m\n`
    );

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
        durationMs: summary.totalDurationMs,
      })
    );
  } finally {
    adapter.close();
  }
}
