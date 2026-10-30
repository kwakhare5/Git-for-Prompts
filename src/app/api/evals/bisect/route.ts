import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  bisectVersions,
  compareVersions,
  DEFAULT_RUNS_PER_CASE,
  selectLatestAttempts,
  summarizeAttemptCosts,
  type Attempt,
  type BisectStep,
  type Version,
} from '@gfp/core';
import { createEvalProviders, providerOverrideSchema } from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
  createNdjsonStreamResponse,
  ensureVersionAttempts,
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

  const { storage, data, headers } = auth;
  if (data.goodVersionNumber >= data.badVersionNumber) {
    return NextResponse.json(
      {
        error: `Good version (v${data.goodVersionNumber}) must be older than bad version (v${data.badVersionNumber}).`,
      },
      { status: 400, headers }
    );
  }

  const [allVersions, devCases, latestJudgeCheck] = await Promise.all([
    storage.listVersions(data.promptId),
    storage.listTestCases(data.promptId, 'dev'),
    storage.getLatestJudgeCheck(data.promptId),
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

  const { execProvider, judgeProvider } = createEvalProviders({
    execProvider: data.execProvider,
    execModel: data.execModel,
    judgeProvider: data.judgeProvider,
    judgeModel: data.judgeModel,
  });

  return createNdjsonStreamResponse(async (emit) => {
    emit({
      type: 'start',
      goodVersionNumber: data.goodVersionNumber,
      badVersionNumber: data.badVersionNumber,
      runsPerCase: data.runsPerCase,
      totalDevCases: devCases.length,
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

      const attempts = await ensureVersionAttempts({
        storage,
        version,
        splitCases: devCases,
        runsPerCase: data.runsPerCase,
        fresh: data.fresh,
        execProvider,
        judgeProvider,
        signal: req.signal,
        onAttemptSaved: () => {
          emit({
            type: 'attempt',
            versionNumber: version.versionNumber,
          });
        },
      });

      attemptsCache.set(version.id, attempts);
      return attempts;
    }

    const result = await bisectVersions({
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
  }, headers);
}
