/**
 * gitforprompts bisect — Binary-search version history to isolate the bad prompt edit.
 */

import {
  DEFAULT_RUNS_PER_CASE,
  assertSameEvalModels,
  modelIdentity,
  bisectVersions,
  planAttemptBackfill,
  type EvaluationQuota,
  compareVersions,
  formatCostDuration,
  selectLatestAttempts,
  summarizeAttemptCosts,
  type Attempt,
  type WordDiffSegment,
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
  formatVerdictText,
  parsePositiveIntFlag,
  parseVersionFlag,
} from './run.js';

export interface BisectCmdOptions extends ProviderFlags {
  runs?: string | number;
  fresh?: boolean;
  concurrency?: string | number;
}

function renderColoredWordDiff(segments: WordDiffSegment[]): string {
  return segments
    .map((seg) => {
      if (seg.type === 'added') return `\x1b[32m{+${seg.value}+}\x1b[0m`;
      if (seg.type === 'removed') return `\x1b[31m[-${seg.value}-]\x1b[0m`;
      return seg.value;
    })
    .join('');
}

export async function cmdBisect(
  name: string,
  goodVStr: string,
  badVStr: string,
  options: BisectCmdOptions = {}
): Promise<void> {
  if (!name || !goodVStr || !badVStr) {
    console.error(
      '\x1b[31mError:\x1b[0m Usage: gitforprompts bisect <name> <goodV> <badV> [-n 5] [--fresh]'
    );
    process.exitCode = 1;
    return;
  }

  const goodNum = parseVersionFlag(goodVStr);
  const badNum = parseVersionFlag(badVStr);
  if (goodNum === null || badNum === null) {
    console.error('\x1b[31mError:\x1b[0m Version numbers must be positive integers (e.g., 1, 5 or v1, v5).');
    process.exitCode = 1;
    return;
  }

  if (goodNum >= badNum) {
    console.error(
      `\x1b[31mError:\x1b[0m Good version (v${goodNum}) must be less than bad version (v${badNum}).`
    );
    process.exitCode = 1;
    return;
  }

  const parsedRuns = parsePositiveIntFlag(options.runs, DEFAULT_RUNS_PER_CASE);
  if (parsedRuns === null) {
    console.error('\x1b[31mError:\x1b[0m --runs must be a positive integer.');
    process.exitCode = 1;
    return;
  }
  const runsPerCase: number = parsedRuns;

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

    const versions = await adapter.listVersions(prompt.id);
    if (!versions.some((v) => v.versionNumber === goodNum)) {
      console.error(`\x1b[31mError:\x1b[0m Good version v${goodNum} not found for "${name}".`);
      process.exitCode = 1;
      return;
    }
    if (!versions.some((v) => v.versionNumber === badNum)) {
      console.error(`\x1b[31mError:\x1b[0m Bad version v${badNum} not found for "${name}".`);
      process.exitCode = 1;
      return;
    }

    const devCases = await adapter.listTestCases(prompt.id, 'dev');
    if (devCases.length === 0) {
      console.error(`\x1b[31mError:\x1b[0m No dev test cases found for "${name}".`);
      process.exitCode = 1;
      return;
    }


    const candidates = versions.filter((version) =>
      version.versionNumber >= goodNum && version.versionNumber <= badNum
    );
    const config = loadConfig();
    const allConfigs = candidates.map((version) => resolveExecAndJudgeProviders(options, config, version.bundle));
    assertSameEvalModels(allConfigs.map(({ models }) => models),
      'Pass --provider and --model to select the same execution settings across the version range.');
    const [resolved] = allConfigs;
    const latestCheck = await adapter.getLatestJudgeCheck(prompt.id, modelIdentity(resolved.models.judge));
    const weakJudgeKappa = latestCheck?.cohensKappa ?? null;
    const plans = new Map(await Promise.all(candidates.map(async (version) => [
      version.id,
      planAttemptBackfill(await adapter.listAttempts(version.id), devCases, runsPerCase, options.fresh, resolved.models),
    ] as const)));
    let remaining = Array.from(plans.values()).reduce((sum, plan) => sum + plan.totalRuns, 0);
    printEvalPlan(resolved, remaining, true);

    const attemptsCache = new Map<string, Attempt[]>();
    const devCaseIds = new Set(devCases.map((c) => c.id));
    const quota: EvaluationQuota = {};

    async function getAttemptsForVersion(version: (typeof versions)[number]): Promise<Attempt[]> {
      const cached = attemptsCache.get(version.id);
      if (cached) return cached;

      const plan = plans.get(version.id);
      if (!plan) throw new Error('Version is outside the planned bisect range.');
      const ensured = await runPlannedVersionAttempts({
        adapter, version, plan, resolved, concurrency, quota,
      });
      remaining -= plan.totalRuns - ensured.remainingRuns;
      if (quota.error) {
        console.log('Remaining work is an upper bound across the version range.');
        printRemainingRuns(remaining, quota.error.message);
        throw new Error('Bisect paused until provider quota resets.');
      }
      attemptsCache.set(version.id, ensured.attempts);
      return ensured.attempts;
    }

    let result;
    try {
      result = await bisectVersions({
        versions,
        goodVersionNumber: goodNum,
        badVersionNumber: badNum,
        compareVersions: async (versionA, versionB) => {
          const attemptsA = await getAttemptsForVersion(versionA);
          const attemptsB = await getAttemptsForVersion(versionB);
          return compareVersions({
            versionAId: versionA.id,
            versionBId: versionB.id,
            split: 'dev',
            runsPerCase,
            testCases: devCases,
            attemptsA,
            attemptsB,
            weakJudgeKappa,
          });
        },
      });
    } catch (err) {
      console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
      return;
    }

    if (weakJudgeKappa !== null && weakJudgeKappa < 0.4) {
      console.log(
        `\x1b[33mWarning:\x1b[0m Weak judge calibration (Cohen's Kappa = ${weakJudgeKappa.toFixed(2)} < 0.40).`
      );
    }

    console.log(
      `\x1b[1m${name}\x1b[0m — bisect v${goodNum}..v${badNum} (dev, ${runsPerCase} run(s)/case)\n`
    );

    for (const step of result.steps) {
      const r = step.result;
      const interval = r.pairedCases >= 2
        ? `${formatSignedPoints(r.gapPoints)} pts, range ${formatSignedPoints(r.ciLow)} to ${formatSignedPoints(r.ciHigh)}; `
        : '';
      console.log(
        `  v${step.versionA.versionNumber} -> v${step.versionB.versionNumber}: ${formatVerdictText(r.verdict)} (${interval}${r.pairedCases}/${r.totalCases} paired cases; errors A / B ${r.errorCountA} / ${r.errorCountB})`
      );
    }

    console.log('');

    if (result.status === 'found') {
      console.log(
        `\x1b[31mCulprit: v${result.culpritVersion.versionNumber}\x1b[0m (regression from v${result.prevVersion.versionNumber})`
      );
      if (result.culpritVersion.commitMessage) {
        console.log(`Message: ${result.culpritVersion.commitMessage}`);
      }
      console.log('');
      const diffsToShow =
        result.fieldWordDiffs.length > 0
          ? result.fieldWordDiffs
          : [{ field: 'content', segments: result.wordDiff }];
      for (const fieldDiff of diffsToShow) {
        console.log(`\x1b[1m[${fieldDiff.field}]\x1b[0m`);
        console.log(`  ${renderColoredWordDiff(fieldDiff.segments)}`);
      }
    } else if (result.status === 'no_single_bad_edit') {
      console.log('\x1b[33mno single bad edit found\x1b[0m');
    } else {
      console.log(`\x1b[33m${result.message}\x1b[0m`);
    }

    const usedAttempts: Attempt[] = [];
    for (const allAttempts of attemptsCache.values()) {
      const devOnly = allAttempts.filter((a) => devCaseIds.has(a.testCaseId));
      usedAttempts.push(...selectLatestAttempts(devOnly, runsPerCase));
    }

    const costs = summarizeAttemptCosts(usedAttempts);

    console.log('');
    console.log(formatCostDuration(costs));
  } catch (err) {
    console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  } finally {
    adapter.close();
  }
}
