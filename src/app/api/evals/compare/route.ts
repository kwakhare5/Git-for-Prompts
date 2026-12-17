import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertSameEvalModels,
  compareVersions,
  DEFAULT_RUNS_PER_CASE,
  modelIdentity,
  planAttemptBackfill,
  type EvaluationQuota,
} from '@gfp/core';
import {
  getLatestJudgeCheck,
  getVersion,
  insertCompareReport,
  listAttempts,
  listTestCases,
} from '@/db/queries';
import {
  assertEvalCredentials,
  createEvalProviders,
  providerOverrideSchema,
  resolveEvalProviderConfig,
} from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
  logHeldOutRun,
  runPlannedVersionAttempts,
  withEvaluationLease,
} from '@/lib/eval-server';

export const dynamic = 'force-dynamic';

const compareRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
    versionAId: z.string().uuid('Invalid version A ID'),
    versionBId: z.string().uuid('Invalid version B ID'),
    split: z.enum(['dev', 'held_out']).default('dev'),
    runsPerCase: z.number().int().min(1).max(20).default(DEFAULT_RUNS_PER_CASE),
    fresh: z.boolean().default(false),
  })
  .merge(providerOverrideSchema);

export async function POST(req: NextRequest) {
  const auth = await authorizeEvalRequest(req, compareRequestSchema);
  if (!auth.ok) return auth.response;

  const { userId, data, headers } = auth;
  const [versionA, versionB] = await Promise.all([
    getVersion(userId, data.versionAId),
    getVersion(userId, data.versionBId),
  ]);

  if (!versionA || versionA.promptId !== data.promptId) {
    return NextResponse.json(
      { error: 'Version A not found for this prompt.' },
      { status: 404, headers }
    );
  }
  if (!versionB || versionB.promptId !== data.promptId) {
    return NextResponse.json(
      { error: 'Version B not found for this prompt.' },
      { status: 404, headers }
    );
  }

  const splitCases = await listTestCases(userId, data.promptId, data.split);
  if (splitCases.length === 0) {
    const label = data.split === 'held_out' ? 'held-out' : 'dev';
    return NextResponse.json(
      { error: `No ${label} test cases found for this prompt.` },
      { status: 400, headers }
    );
  }

  const sameVersion = versionA.id === versionB.id;
  try {
    const configA = resolveEvalProviderConfig(data, versionA.bundle);
    if (!sameVersion) {
      const configB = resolveEvalProviderConfig(data, versionB.bundle);
      assertSameEvalModels(
        [configA, configB],
        'Choose the same execution provider and model under Advanced settings.'
      );
    }
    assertEvalCredentials(configA);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Model configuration is invalid.' },
      { status: 400, headers }
    );
  }

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
    const providers = createEvalProviders(data, versionA.bundle, lease.providerRequest(signal));
    const [existingA, existingB] = await Promise.all([
      listAttempts(userId, versionA.id),
      sameVersion ? [] : listAttempts(userId, versionB.id),
    ]);

    const planA = planAttemptBackfill(existingA, splitCases, data.runsPerCase, data.fresh, providers.config);
    const planB = sameVersion
      ? null
      : planAttemptBackfill(existingB, splitCases, data.runsPerCase, data.fresh, providers.config);

    const total = planA.totalRuns + (planB?.totalRuns ?? 0);
    const quota: EvaluationQuota = {};
    let completed = 0;

    emit({
      type: 'start',
      total,
      versionAId: versionA.id,
      versionBId: versionB.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
      models: providers.config,
      newCalls: { execution: total, judge: total },
    });

    const backfillA = await runPlannedVersionAttempts({
      userId,
      version: versionA,
      plan: planA,
      providers,
      lease,
      quota,
      signal,
      onAttemptSaved: async (attempt) => {
        emit({ type: 'progress', phase: 'versionA', completed: ++completed, total, attempt });
      },
    });
    const backfillB =
      planB &&
      (await runPlannedVersionAttempts({
        userId,
        version: versionB,
        plan: planB,
        providers,
        lease,
        quota,
        signal,
        onAttemptSaved: async (attempt) => {
          emit({ type: 'progress', phase: 'versionB', completed: ++completed, total, attempt });
        },
      }));

    const latestJudgeCheck = await getLatestJudgeCheck(
      userId,
      data.promptId,
      modelIdentity(providers.config.judge)
    );

    const result = compareVersions({
      versionAId: versionA.id,
      versionBId: versionB.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
      testCases: splitCases,
      attemptsA: backfillA.attempts,
      attemptsB: backfillB?.attempts ?? backfillA.attempts,
      weakJudgeKappa: latestJudgeCheck?.cohensKappa ?? null,
    });

    signal.throwIfAborted();
    const report = await insertCompareReport(
      userId,
      {
        promptId: data.promptId,
        versionAId: versionA.id,
        versionBId: versionB.id,
        split: data.split,
        runsPerCase: data.runsPerCase,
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
      },
      lease
    );

    const { heldOutRunCount, heldOutWarning } =
      data.split === 'held_out'
        ? await logHeldOutRun({
            userId,
            promptId: data.promptId,
            versionId: data.versionBId,
            compareReportId: report.id,
            lease,
          })
        : { heldOutRunCount: 0, heldOutWarning: false };

    emit({
      type: 'done',
      report,
      result,
      remainingRuns: backfillA.remainingRuns + (backfillB?.remainingRuns ?? 0),
      quotaError: quota.error?.message,
      heldOutWarning,
      heldOutRunCount,
    });
  });
}
