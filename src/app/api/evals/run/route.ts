import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_RUNS_PER_CASE,
  planAttemptBackfill,
  summarizeAttempts,
} from '@gfp/core';
import { createEvalProviders, providerOverrideSchema } from '@/lib/ai-provider';
import {
  authorizeEvalRequest,
  runPlannedVersionAttempts,
  withEvaluationLease,
} from '@/lib/eval-server';

export const dynamic = 'force-dynamic';

const runRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
    versionId: z.string().uuid('Invalid version ID'),
    split: z.enum(['dev', 'held_out']).default('dev'),
    runsPerCase: z.number().int().min(1).max(20).default(DEFAULT_RUNS_PER_CASE),
    fresh: z.boolean().default(false),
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

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
    const providers = createEvalProviders(data, version.bundle, lease.providerRequest(signal));
    const existing = await storage.listAttempts(version.id);
    const plan = planAttemptBackfill(existing, splitCases, data.runsPerCase, data.fresh, providers.config);
    emit({
      type: 'start',
      total: plan.totalRuns,
      versionId: version.id,
      split: data.split,
      runsPerCase: data.runsPerCase,
      models: providers.config,
      newCalls: plan.newCalls,
    });

    let heldOutLogged = false;
    const { attempts, remainingRuns, quotaError } = await runPlannedVersionAttempts({
      storage, version, plan, providers, lease, signal,
      onAttemptSaved: async (attempt, completed) => {
        if (data.split === 'held_out' && !heldOutLogged) {
          heldOutLogged = true;
          await storage.insertHeldOutRun({
            promptId: data.promptId,
            versionId: version.id,
            compareReportId: null,
          }, lease);
        }
        emit({ type: 'attempt', completed, total: plan.totalRuns, attempt });
      },
    });

    signal.throwIfAborted();
    const summary = summarizeAttempts(version.id, splitCases, attempts, data.runsPerCase);

    let heldOutWarning = false;
    let heldOutRunCount = 0;

    if (data.split === 'held_out') {
      if (!heldOutLogged) {
        await storage.insertHeldOutRun({
          promptId: data.promptId,
          versionId: version.id,
          compareReportId: null,
        }, lease);
      }
      const heldOutRuns = await storage.listHeldOutRuns(data.promptId);
      heldOutRunCount = heldOutRuns.length;
      heldOutWarning = heldOutRunCount > 1;
    }

    emit({
      type: 'done',
      summary,
      remainingRuns,
      quotaError,
      heldOutWarning,
      heldOutRunCount,
    });
  });
}
