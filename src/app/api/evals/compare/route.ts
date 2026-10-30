import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  compareVersions,
  DEFAULT_RUNS_PER_CASE,
  planAttemptBackfill,
  runEvaluation,
} from '@gfp/core';
import { createEvalProviders, providerOverrideSchema } from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
  createNdjsonStreamResponse,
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

  const { execProvider, judgeProvider } = createEvalProviders({
    execProvider: data.execProvider,
    execModel: data.execModel,
    judgeProvider: data.judgeProvider,
    judgeModel: data.judgeModel,
  });

  return createNdjsonStreamResponse(async (emit) => {
    const [existingA, existingB] = await Promise.all([
      storage.listAttempts(versionA.id),
      versionA.id === versionB.id ? Promise.resolve([]) : storage.listAttempts(versionB.id),
    ]);

    const planA = planAttemptBackfill(existingA, splitCases, data.runsPerCase, data.fresh);
    const planB =
      versionA.id === versionB.id
        ? { groups: [], totalRuns: 0, runNumberOffsets: new Map<string, number>() }
        : planAttemptBackfill(existingB, splitCases, data.runsPerCase, data.fresh);

    const total = planA.totalRuns + planB.totalRuns;
    let completed = 0;
    let heldOutLogged = false;

    const recordHeldOutOnAttempt = async () => {
      if (data.split === 'held_out' && !heldOutLogged) {
        heldOutLogged = true;
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: versionB.id,
          compareReportId: null,
        });
      }
    };

    emit({
      type: 'start',
      total,
      versionAId: versionA.id,
      versionBId: versionB.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
    });

    for (const group of planA.groups) {
      await runEvaluation({
        versionId: versionA.id,
        bundle: versionA.bundle,
        content: versionA.content,
        testCases: group.testCases,
        runsPerCase: group.neededRuns,
        runNumberOffsets: planA.runNumberOffsets,
        execProvider,
        judgeProvider,
        signal: req.signal,
        onAttempt: async (attempt) => {
          const [saved] = await storage.insertAttempts([attempt]);
          if (saved) {
            await recordHeldOutOnAttempt();
          }
          completed += 1;
          emit({
            type: 'progress',
            phase: 'versionA',
            completed,
            total,
            attempt: saved,
          });
        },
      });
    }

    for (const group of planB.groups) {
      await runEvaluation({
        versionId: versionB.id,
        bundle: versionB.bundle,
        content: versionB.content,
        testCases: group.testCases,
        runsPerCase: group.neededRuns,
        runNumberOffsets: planB.runNumberOffsets,
        execProvider,
        judgeProvider,
        signal: req.signal,
        onAttempt: async (attempt) => {
          const [saved] = await storage.insertAttempts([attempt]);
          if (saved) {
            await recordHeldOutOnAttempt();
          }
          completed += 1;
          emit({
            type: 'progress',
            phase: 'versionB',
            completed,
            total,
            attempt: saved,
          });
        },
      });
    }

    const [attemptsA, attemptsB, latestJudgeCheck] = await Promise.all([
      storage.listAttempts(versionA.id),
      versionB.id === versionA.id ? storage.listAttempts(versionA.id) : storage.listAttempts(versionB.id),
      storage.getLatestJudgeCheck(data.promptId),
    ]);

    const result = compareVersions({
      versionAId: versionA.id,
      versionBId: versionB.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
      testCases: splitCases,
      attemptsA,
      attemptsB,
      weakJudgeKappa: latestJudgeCheck?.cohensKappa ?? null,
    });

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
    });

    let heldOutWarning = false;
    let heldOutRunCount = 0;

    if (data.split === 'held_out') {
      if (!heldOutLogged) {
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: versionB.id,
          compareReportId: report.id,
        });
      }
      const heldOutRuns = await storage.listHeldOutRuns(data.promptId);
      heldOutRunCount = heldOutRuns.length;
      heldOutWarning = heldOutRunCount > 1;
    }

    emit({
      type: 'done',
      report,
      result,
      heldOutWarning,
      heldOutRunCount,
    });
  }, headers);
}
