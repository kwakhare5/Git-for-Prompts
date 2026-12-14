import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  assertSameEvalModels,
  bisectVersions,
  compareVersions,
  DEFAULT_RUNS_PER_CASE,
  modelIdentity,
  planAttemptBackfill,
  ProviderDailyQuotaError,
  selectLatestAttempts,
  summarizeAttemptCosts,
  type Attempt,
  type BisectStep,
  type EvaluationQuota,
  type Version,
} from '@gfp/core';
import {
  getLatestJudgeCheck,
  listAttempts,
  listTestCases,
  listVersions,
} from '@/db/queries';
import {
  assertEvalCredentials,
  createEvalProviders,
  providerOverrideSchema,
  resolveEvalProviderConfig,
} from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
  runPlannedVersionAttempts,
  withEvaluationLease,
} from '@/lib/eval-server';

export const dynamic = 'force-dynamic';

const bisectRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
    goodVersionNumber: z.number().int().min(1),
    badVersionNumber: z.number().int().min(1),
    runsPerCase: z.number().int().min(1).max(20).default(DEFAULT_RUNS_PER_CASE),
    fresh: z.boolean().default(false),
  })
  .merge(providerOverrideSchema);

export async function POST(req: NextRequest) {
  const auth = await authorizeEvalRequest(req, bisectRequestSchema);
  if (!auth.ok) return auth.response;

  const { userId, data, headers } = auth;
  if (data.goodVersionNumber >= data.badVersionNumber) {
    return NextResponse.json(
      {
        error: `Good version (v${data.goodVersionNumber}) must be older than bad version (v${data.badVersionNumber}).`,
      },
      { status: 400, headers }
    );
  }

  const [allVersions, devCases] = await Promise.all([
    listVersions(userId, data.promptId),
    listTestCases(userId, data.promptId, 'dev'),
  ]);

  if (devCases.length === 0) {
    return NextResponse.json(
      { error: 'No dev test cases found. Bisect runs exclusively on the dev split.' },
      { status: 400, headers }
    );
  }

  const hasGood = allVersions.some((v) => v.versionNumber === data.goodVersionNumber);
  const hasBad = allVersions.some((v) => v.versionNumber === data.badVersionNumber);
  if (!hasGood || !hasBad) {
    return NextResponse.json(
      { error: 'Selected good or bad version was not found in version history.' },
      { status: 404, headers }
    );
  }

  const candidates = allVersions.filter(
    (version) =>
      version.versionNumber >= data.goodVersionNumber &&
      version.versionNumber <= data.badVersionNumber
  );

  try {
    const configs = candidates.map((version) => resolveEvalProviderConfig(data, version.bundle));
    assertSameEvalModels(
      configs,
      'Choose the same execution provider and model for the version range under Advanced settings.'
    );
    assertEvalCredentials(configs[0]);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Model configuration is invalid.' },
      { status: 400, headers }
    );
  }

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
    const providers = createEvalProviders(data, candidates[0].bundle, lease.providerRequest(signal));
    const latestJudgeCheck = await getLatestJudgeCheck(
      userId,
      data.promptId,
      modelIdentity(providers.config.judge)
    );
    const plans = new Map(
      await Promise.all(
        candidates.map(async (version) => [
          version.id,
          planAttemptBackfill(
            await listAttempts(userId, version.id),
            devCases,
            data.runsPerCase,
            data.fresh,
            providers.config
          ),
        ] as const)
      )
    );
    let remainingRuns = Array.from(plans.values()).reduce((sum, plan) => sum + plan.totalRuns, 0);
    const quota: EvaluationQuota = {};

    emit({
      type: 'start',
      goodVersionNumber: data.goodVersionNumber,
      badVersionNumber: data.badVersionNumber,
      runsPerCase: data.runsPerCase,
      totalDevCases: devCases.length,
      models: providers.config,
      newCalls: { execution: remainingRuns, judge: remainingRuns },
      estimateIsUpperBound: true,
    });

    const attemptsCache = new Map<string, Attempt[]>();

    async function loadOrRunVersion(version: Version): Promise<Attempt[]> {
      const cached = attemptsCache.get(version.id);
      if (cached) return cached;

      emit({
        type: 'status',
        message: `Preparing dev attempts for v${version.versionNumber}...`,
        versionNumber: version.versionNumber,
      });

      const plan = plans.get(version.id);
      if (!plan) throw new Error('Version is outside the planned bisect range.');
      const backfill = await runPlannedVersionAttempts({
        userId,
        version,
        plan,
        providers,
        lease,
        quota,
        signal,
        onAttemptSaved: () => emit({ type: 'attempt', versionNumber: version.versionNumber }),
      });
      remainingRuns -= plan.totalRuns - backfill.remainingRuns;
      if (quota.error) throw quota.error;

      attemptsCache.set(version.id, backfill.attempts);
      return backfill.attempts;
    }

    let result;
    try {
      result = await bisectVersions({
        versions: allVersions,
        goodVersionNumber: data.goodVersionNumber,
        badVersionNumber: data.badVersionNumber,
        compareVersions: async (versionA, versionB) => {
          const attemptsA = await loadOrRunVersion(versionA);
          const attemptsB = await loadOrRunVersion(versionB);

          const cmpResult = compareVersions({
            versionAId: versionA.id,
            versionBId: versionB.id,
            split: 'dev',
            runsPerCase: data.runsPerCase,
            testCases: devCases,
            attemptsA,
            attemptsB,
            weakJudgeKappa: latestJudgeCheck?.cohensKappa ?? null,
          });

          const step: BisectStep = { versionA, versionB, result: cmpResult };
          emit({ type: 'step', step });

          return cmpResult;
        },
      });
    } catch (error) {
      if (!(error instanceof ProviderDailyQuotaError)) throw error;
      emit({ type: 'quota', remainingRuns, quotaError: error.message, estimateIsUpperBound: true });
      return;
    }

    const devCaseIds = new Set(devCases.map((c) => c.id));
    const usedAttempts: Attempt[] = [];
    for (const allAttempts of attemptsCache.values()) {
      const devOnly = allAttempts.filter((a) => devCaseIds.has(a.testCaseId));
      usedAttempts.push(...selectLatestAttempts(devOnly, data.runsPerCase));
    }
    const costs = summarizeAttemptCosts(usedAttempts);

    emit({
      type: 'done',
      result,
      costs,
    });
  });
}
