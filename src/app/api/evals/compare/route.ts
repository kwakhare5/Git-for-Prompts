import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertSameEvalModels,
  modelIdentity,
  compareVersions,
  DEFAULT_RUNS_PER_CASE,
  planAttemptBackfill,
  type EvaluationQuota,
} from '@gfp/core';
import { createEvalProviders, providerOverrideSchema } from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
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

  const { storage, data, headers } = auth;
  const [versionA, versionB] = await Promise.all([
    storage.getVersion(data.versionAId),
    storage.getVersion(data.versionBId),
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

  const splitCases = await storage.listTestCases(data.promptId, data.split);
  if (splitCases.length === 0) {
    const label = data.split === 'held_out' ? 'held-out' : 'dev';
    return NextResponse.json(
      { error: `No ${label} test cases found for this prompt.` },
      { status: 400, headers }
    );
  }

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
    const providers = createEvalProviders(data, versionA.bundle, lease.providerRequest(signal));
    const sameVersion = versionA.id === versionB.id;
    if (!sameVersion) {
      const other = createEvalProviders(data, versionB.bundle);
      assertSameEvalModels([providers.config, other.config],
        'Choose the same execution provider and model under Advanced settings.');
    }
    const [existingA, existingB] = await Promise.all([
      storage.listAttempts(versionA.id),
      sameVersion ? [] : storage.listAttempts(versionB.id),
    ]);

    const planA = planAttemptBackfill(existingA, splitCases, data.runsPerCase, data.fresh, providers.config);
    const planB = sameVersion ? null
      : planAttemptBackfill(existingB, splitCases, data.runsPerCase, data.fresh, providers.config);

    const total = planA.totalRuns + (planB?.totalRuns ?? 0);
    const quota: EvaluationQuota = {};
    let completed = 0;
    let heldOutLogged = false;

    async function recordHeldOutOnAttempt() {
      if (data.split === 'held_out' && !heldOutLogged) {
        heldOutLogged = true;
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: data.versionBId,
          compareReportId: null,
        }, lease);
      }
    }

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
      storage, version: versionA, plan: planA, providers, lease, quota, signal,
      onAttemptSaved: async (attempt) => {
        await recordHeldOutOnAttempt();
        emit({ type: 'progress', phase: 'versionA', completed: ++completed, total, attempt });
      },
    });
    const backfillB = planB && await runPlannedVersionAttempts({
      storage, version: versionB, plan: planB, providers, lease, quota, signal,
      onAttemptSaved: async (attempt) => {
        await recordHeldOutOnAttempt();
        emit({ type: 'progress', phase: 'versionB', completed: ++completed, total, attempt });
      },
    });

    const latestJudgeCheck = await storage.getLatestJudgeCheck(data.promptId, modelIdentity(providers.config.judge));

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
    const report = await storage.insertCompareReport({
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
    }, lease);

    let heldOutWarning = false;
    let heldOutRunCount = 0;

    if (data.split === 'held_out') {
      if (!heldOutLogged) {
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: data.versionBId,
          compareReportId: report.id,
        }, lease);
      }
      const heldOutRuns = await storage.listHeldOutRuns(data.promptId);
      heldOutRunCount = heldOutRuns.length;
      heldOutWarning = heldOutRunCount > 1;
    }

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
