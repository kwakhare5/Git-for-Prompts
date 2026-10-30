import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_RUNS_PER_CASE,
  planAttemptBackfill,
  runEvaluation,
  summarizeAttempts,
  type Attempt,
} from '@gfp/core';
import { createEvalProviders, providerOverrideSchema } from '@/lib/ai-provider';
import { authorizeEvalRequest, createNdjsonStreamResponse } from '@/lib/eval-server';

export const dynamic = 'force-dynamic';

const runRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
    versionId: z.string().uuid('Invalid version ID'),
    split: z.enum(['dev', 'held_out']).default('dev'),
    runsPerCase: z.number().int().min(1).max(20).default(DEFAULT_RUNS_PER_CASE),
  })
  .merge(providerOverrideSchema);

export async function POST(req: NextRequest) {
  const auth = await authorizeEvalRequest(req, runRequestSchema);
  if (!auth.ok) return auth.response;

  const { storage, data, headers } = auth;
  const version = await storage.getVersion(data.versionId);
  if (!version || version.promptId !== data.promptId) {
    return NextResponse.json(
      { error: 'Version not found for this prompt.' },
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
    const total = splitCases.length * data.runsPerCase;
    emit({
      type: 'start',
      total,
      versionId: version.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
    });

    const existingAttempts = await storage.listAttempts(version.id);
    const plan = planAttemptBackfill(existingAttempts, splitCases, data.runsPerCase, true);

    const savedAttempts: Attempt[] = [];
    let heldOutLogged = false;

    await runEvaluation({
      versionId: version.id,
      bundle: version.bundle,
      content: version.content,
      testCases: splitCases,
      runsPerCase: data.runsPerCase,
      runNumberOffsets: plan.runNumberOffsets,
      execProvider,
      judgeProvider,
      signal: req.signal,
      onAttempt: async (attempt, completed, totalCount) => {
        const [saved] = await storage.insertAttempts([attempt]);
        if (saved) {
          if (data.split === 'held_out' && !heldOutLogged) {
            heldOutLogged = true;
            await storage.insertHeldOutRun({
              promptId: data.promptId,
              versionId: version.id,
              compareReportId: null,
            });
          }
          savedAttempts.push(saved);
          emit({
            type: 'attempt',
            completed,
            total: totalCount,
            attempt: saved,
          });
        }
      },
    });

    const summary = summarizeAttempts(
      version.id,
      splitCases,
      savedAttempts,
      data.runsPerCase
    );

    let heldOutWarning = false;
    let heldOutRunCount = 0;

    if (data.split === 'held_out') {
      if (!heldOutLogged) {
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: version.id,
          compareReportId: null,
        });
      }
      const heldOutRuns = await storage.listHeldOutRuns(data.promptId);
      heldOutRunCount = heldOutRuns.length;
      heldOutWarning = heldOutRunCount > 1;
    }

    emit({
      type: 'done',
      summary,
      heldOutWarning,
      heldOutRunCount,
    });
  }, headers);
}
