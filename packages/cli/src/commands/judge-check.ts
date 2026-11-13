/**
 * gitforprompts judge-check — Measure AI judge agreement (Cohen's Kappa) and consistency
 * (order-swap & plain repeat flip rates) against human labels.
 */

import {
  computeFlipRate,
  computeJudgeAgreement,
  evaluateJudgeCalibrationItem,
  formatCostDuration,
  modelIdentity,
  ProviderDailyQuotaError,
  sumNullable,
  type EvaluationQuota,
  type FlipRatePair,
  type FlipRateResult,
  type JudgeAgreementPair,
  type KappaBand,
  type TestCase,
} from '@gfp/core';
import { getDbPath, loadConfig } from '../config.js';
import { createSqliteAdapter } from '../db/sqlite.js';
import {
  assertProviderCredentials,
  resolveExecAndJudgeProviders,
  type ProviderFlags,
  type ResolvedEvalProviders,
} from '../providers.js';

export type JudgeCheckOptions = ProviderFlags;

function formatKappaBand(band: KappaBand): string {
  return band === 'very_good' ? 'very good' : band;
}

function formatFlipRate(result: FlipRateResult): string {
  const rate = result.validPairs > 0 ? `${(result.flipRate * 100).toFixed(1)}%` : 'unavailable';
  return `${rate} (${result.flips}/${result.validPairs}) · ${result.errorCount} excluded for judge errors`;
}

export async function cmdJudgeCheck(
  name: string,
  options: JudgeCheckOptions = {}
): Promise<void> {
  if (!name) {
    console.error(
      '\x1b[31mError:\x1b[0m Prompt name is required. Usage: gitforprompts judge-check <name>'
    );
    process.exitCode = 1;
    return;
  }

  let resolved: ResolvedEvalProviders;
  let judgeModel: string;
  try {
    resolved = resolveExecAndJudgeProviders(options, loadConfig());
    assertProviderCredentials(resolved.judgeSpec, 'judge');
    judgeModel = modelIdentity(resolved.models.judge);
    if (judgeModel.length > 255) {
      throw new Error('Judge provider and model must fit within 255 characters.');
    }
  } catch (err) {
    console.error(`\x1b[31mError:\x1b[0m ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
    return;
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

    const labels = await adapter.listHumanLabelsForPrompt(prompt.id);
    if (labels.length === 0) {
      console.error(
        `\x1b[31mError:\x1b[0m No human labels found for "${name}". Run \`gitforprompts label ${name}\` first.`
      );
      process.exitCode = 1;
      return;
    }

    if (labels.length < 10) {
      console.log(
        `\x1b[33mWarning:\x1b[0m Only ${labels.length} labeled attempt(s). Calibration is noisy below 10 labels (recommended: ~40).`
      );
    } else if (labels.length < 40) {
      console.log(
        `\x1b[33mWarning:\x1b[0m ${labels.length} labeled attempt(s) found (recommended: ~40 for reliable judge calibration).`
      );
    }

    const testCases = await adapter.listTestCases(prompt.id);
    const testCaseMap = new Map<string, TestCase>(testCases.map((tc) => [tc.id, tc]));

    const agreementPairs: JudgeAgreementPair[] = [];
    const swapPairs: FlipRatePair[] = [];
    const repeatPairs: FlipRatePair[] = [];
    const tokenIns: Array<number | null> = [];
    const tokenOuts: Array<number | null> = [];
    const durations: Array<number | null> = [];
    const quota: EvaluationQuota = {};
    let firstJudgeError: string | null = null;

    for (const entry of labels) {
      const tc = testCaseMap.get(entry.attempt.testCaseId);
      if (!tc || entry.attempt.actualOutput === null) continue;

      const { normal, orderSwap, repeat } = await evaluateJudgeCalibrationItem({
        inputText: tc.inputText,
        actualOutput: entry.attempt.actualOutput,
        expectedCriteria: tc.expectedCriteria,
        judgeProvider: resolved.judgeProvider,
        expectedJudge: resolved.models.judge,
        quota,
      });

      firstJudgeError ??= normal.errorMessage;
      for (const res of [normal, orderSwap, repeat]) {
        tokenIns.push(res.tokensIn);
        tokenOuts.push(res.tokensOut);
        durations.push(res.durationMs);
      }

      agreementPairs.push({ human: entry.label, judge: normal.status });
      swapPairs.push({ baseline: normal.status, comparison: orderSwap.status });
      repeatPairs.push({ baseline: normal.status, comparison: repeat.status });
    }

    if (agreementPairs.length === 0) {
      console.error(
        `\x1b[31mError:\x1b[0m No labeled attempts with matching test cases and outputs found for "${name}".`
      );
      process.exitCode = 1;
      return;
    }

    const agreement = computeJudgeAgreement(agreementPairs);
    if (agreement.sampleSize === 0) {
      console.error(
        `No valid agreement pairs (${agreement.errorCount} excluded for judge errors).${firstJudgeError ? ` ${firstJudgeError}` : ''}`
      );
      process.exitCode = 1;
      return;
    }
    const swapFlip = computeFlipRate(swapPairs);
    const repeatFlip = computeFlipRate(repeatPairs);

    const totalTokensIn = sumNullable(tokenIns);
    const totalTokensOut = sumNullable(tokenOuts);
    const totalDurationMs = sumNullable(durations);

    await adapter.insertJudgeCheck({
      promptId: prompt.id,
      judgeModel,
      sampleSize: agreement.sampleSize,
      rawAgreement: agreement.rawAgreement,
      cohensKappa: agreement.cohensKappa,
      orderSwapFlipRate: swapFlip.flipRate,
      repeatFlipRate: repeatFlip.flipRate,
      tokensIn: totalTokensIn,
      tokensOut: totalTokensOut,
      durationMs: totalDurationMs,
    });

    console.log(`\x1b[1m${name}\x1b[0m — Judge Check (${judgeModel}, n=${agreement.sampleSize})\n`);
    const rawAgreement = `${(agreement.rawAgreement * 100).toFixed(1)}%`;
    const kappa = `${agreement.cohensKappa.toFixed(3)} (${formatKappaBand(agreement.kappaBand)})`;
    console.log(`Raw agreement:       ${rawAgreement}`);
    console.log(`Cohen's Kappa:       ${kappa}`);
    console.log(
      `Agreement sample:    ${agreement.sampleSize} valid pairs · ${agreement.errorCount} excluded for judge errors`
    );
    console.log(`Order-swap flip rate: ${formatFlipRate(swapFlip)}`);
    console.log(`Repeat flip rate:     ${formatFlipRate(repeatFlip)}`);

    if (agreement.cohensKappa < 0.4) {
      console.log(
        '\x1b[33mWarning:\x1b[0m Kappa < 0.40 (weak). Future `compare` verdicts will display a weak-judge warning.'
      );
    }

    const partialUsage = {
      tokensInPartial: totalTokensIn !== null && tokenIns.includes(null),
      tokensOutPartial: totalTokensOut !== null && tokenOuts.includes(null),
    };
    console.log(
      formatCostDuration({
        tokensIn: totalTokensIn,
        tokensOut: totalTokensOut,
        durationMs: totalDurationMs,
        ...partialUsage,
      })
    );
  } catch (error) {
    if (!(error instanceof ProviderDailyQuotaError)) throw error;
    console.error(`${error.message} Run judge-check again after the quota resets.`);
    process.exitCode = 1;
  } finally {
    adapter.close();
  }
}
