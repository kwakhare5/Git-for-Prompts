/**
 * gitforprompts compare — Paired case-level bootstrap comparison between two versions.
 */

import {
  DEFAULT_RUNS_PER_CASE,
  assertSameEvalModels,
  modelIdentity,
  compareVersions,
  planAttemptBackfill,
  type EvaluationQuota,
  formatCostDuration,
  type CompareVerdict,
} from '@gfp/core';
import { getDbPath, loadConfig } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';
import {
  resolveExecAndJudgeProviders,
  type ProviderFlags,
} from '../providers.js';
import {
  runPlannedVersionAttempts,
  printEvalPlan,
  printRemainingRuns,
  formatSignedPoints,
  formatSplitLabel,
  formatVerdictText,
  parsePositiveIntFlag,
  parseSplitFlag,
  parseVersionFlag,
  printHeldOutWarning,
} from './run.js';

export interface CompareOptions extends ProviderFlags {
  runs?: string | number;
  split?: string;
  fresh?: boolean;
  concurrency?: string | number;
}

function colorForVerdict(verdict: CompareVerdict): string {
  switch (verdict) {
    case 'BETTER':
      return '\x1b[32m';
    case 'WORSE':
      return '\x1b[31m';
    case 'CANT_TELL':
    case 'UNRELIABLE':
      return '\x1b[33m';
  }
}

export async function cmdCompare(
  name: string,
  vAStr: string,
  vBStr: string,
  options: CompareOptions = {}
): Promise<void> {
  if (!name || !vAStr || !vBStr) {
    console.error(
      '\x1b[31mError:\x1b[0m Usage: gitforprompts compare <name> <vA> <vB> [-n 5] [--split dev|held-out]'
    );
    process.exitCode = 1;
    return;
  }

  const vANum = parseVersionFlag(vAStr);
  const vBNum = parseVersionFlag(vBStr);
  if (vANum === null || vBNum === null) {
    console.error('\x1b[31mError:\x1b[0m Version numbers must be positive integers (e.g., 1, 2 or v1, v2).');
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

    const verA = await adapter.getVersionByNumber(prompt.id, vANum);
    if (!verA) {
      console.error(`\x1b[31mError:\x1b[0m Version v${vANum} not found for "${name}".`);
      process.exitCode = 1;
      return;
    }

    const verB = await adapter.getVersionByNumber(prompt.id, vBNum);
    if (!verB) {
      console.error(`\x1b[31mError:\x1b[0m Version v${vBNum} not found for "${name}".`);
      process.exitCode = 1;
      return;
    }

    const splitCases = await adapter.listTestCases(prompt.id, split);
    if (splitCases.length === 0) {
      console.error(
        `\x1b[31mError:\x1b[0m No ${formatSplitLabel(split)} test cases found for "${name}".`
      );
      process.exitCode = 1;
      return;
    }

    const config = loadConfig();
    const resolved = resolveExecAndJudgeProviders(options, config, verA.bundle);
    const sameVersion = verB.id === verA.id;
    if (!sameVersion) {
      const other = resolveExecAndJudgeProviders(options, config, verB.bundle);
      assertSameEvalModels([resolved.models, other.models],
        'Pass --provider and --model to select the same execution settings for both versions.');
    }

    const [existingA, existingB] = await Promise.all([
      adapter.listAttempts(verA.id),
      sameVersion ? [] : adapter.listAttempts(verB.id),
    ]);
    const planA = planAttemptBackfill(existingA, splitCases, runsPerCase, options.fresh, resolved.models);
    const planB = sameVersion ? null
      : planAttemptBackfill(existingB, splitCases, runsPerCase, options.fresh, resolved.models);
    const quota: EvaluationQuota = {};
    printEvalPlan(resolved, planA.totalRuns + (planB?.totalRuns ?? 0));
    const backfillA = await runPlannedVersionAttempts({
      adapter, version: verA, plan: planA, resolved, concurrency, quota,
    });
    const backfillB = planB && await runPlannedVersionAttempts({
      adapter, version: verB, plan: planB, resolved, concurrency, quota,
    });
    const attemptsA = backfillA.attempts;
    const attemptsB = backfillB?.attempts ?? attemptsA;
    printRemainingRuns(backfillA.remainingRuns + (backfillB?.remainingRuns ?? 0), quota.error?.message);

    const latestCheck = await adapter.getLatestJudgeCheck(prompt.id, modelIdentity(resolved.models.judge));
    const weakJudgeKappa = latestCheck?.cohensKappa ?? null;

    const result = compareVersions({
      versionAId: verA.id,
      versionBId: verB.id,
      split,
      runsPerCase,
      testCases: splitCases,
      attemptsA,
      attemptsB,
      weakJudgeKappa,
    });

    const savedReport = await adapter.insertCompareReport({
      promptId: prompt.id,
      versionAId: verA.id,
      versionBId: verB.id,
      split,
      runsPerCase,
      verdict: result.verdict,
      gapPoints: result.gapPoints,
      ciLow: result.ciLow,
      ciHigh: result.ciHigh,
      errorRateA: result.errorRateA,
      errorRateB: result.errorRateB,
      totalTokensIn: result.totalTokensIn,
      totalTokensOut: result.totalTokensOut,
      totalDurationMs: result.totalDurationMs,
      weakJudgeWarning: result.weakJudgeWarning,
    });

    if (split === 'held_out') {
      await adapter.insertHeldOutRun({
        promptId: prompt.id,
        versionId: verB.id,
        compareReportId: savedReport.id,
      });
      const heldOutRuns = await adapter.listHeldOutRuns(prompt.id);
      if (heldOutRuns.length > 1) {
        printHeldOutWarning(name, heldOutRuns.length);
      }
    }

    if (result.weakJudgeWarning && latestCheck) {
      console.log(
        `\x1b[33mWarning:\x1b[0m Weak judge calibration (Cohen's Kappa = ${latestCheck.cohensKappa.toFixed(2)} < 0.40). Run \`gitforprompts judge-check ${name}\` or improve judge criteria.`
      );
    }

    const verdictText = formatVerdictText(result.verdict);
    const verdictColor = colorForVerdict(result.verdict);

    console.log(
      `\x1b[1m${name}\x1b[0m — v${verA.versionNumber} vs v${verB.versionNumber} (${formatSplitLabel(split)}, ${runsPerCase} run(s)/case)`
    );
    console.log(`Verdict: ${verdictColor}\x1b[1m${verdictText}\x1b[0m`);
    if (result.pairedCases >= 2) {
      console.log(
        `Delta:   ${formatSignedPoints(result.gapPoints)} points, range ${formatSignedPoints(result.ciLow)} to ${formatSignedPoints(result.ciHigh)}`
      );
    }
    if (result.insufficientCoverage) {
      console.log('A decisive verdict requires at least 10 paired cases and 90% coverage.');
    }
    const missingA = result.totalCases * runsPerCase - result.totalAttemptsA;
    const missingB = result.totalCases * runsPerCase - result.totalAttemptsB;
    console.log(`Paired cases: ${result.pairedCases}/${result.totalCases}. Missing attempts A / B: ${missingA} / ${missingB}.`);
    if (result.pairedCases > 0) console.log(
      `Rates:   v${verA.versionNumber}: ${(result.passRateA * 100).toFixed(1)}% · v${verB.versionNumber}: ${(result.passRateB * 100).toFixed(1)}% (${result.pairedCases}/${result.totalCases} paired cases)`
    );

    if (result.errorCountA > 0 || result.errorCountB > 0) {
      if (result.errorCountA > 0) {
        console.log(
          `\x1b[33m${result.errorCountA} of ${result.totalAttemptsA} attempts errored on v${verA.versionNumber}\x1b[0m`
        );
      }
      if (result.errorCountB > 0) {
        console.log(
          `\x1b[33m${result.errorCountB} of ${result.totalAttemptsB} attempts errored on v${verB.versionNumber}\x1b[0m`
        );
      }
    }

    console.log(
      formatCostDuration({
        tokensIn: result.totalTokensIn,
        tokensOut: result.totalTokensOut,
        tokensInPartial: result.tokensInPartial,
        tokensOutPartial: result.tokensOutPartial,
        durationMs: result.totalDurationMs,
      })
    );

    if (result.verdict === 'WORSE' || result.verdict === 'UNRELIABLE') {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  } finally {
    adapter.close();
  }
}
