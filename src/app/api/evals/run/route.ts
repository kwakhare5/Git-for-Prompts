import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_RUNS_PER_CASE,
  planAttemptBackfill,
  summarizeAttempts,
} from '@gfp/core';
import { getVersion, listAttempts, listTestCases } from '@/db/queries';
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

  const { userId, data, headers } = auth;
  const version = await getVersion(userId, data.versionId);
  if (!version || version.promptId !== data.promptId) {
    return NextResponse.json(
      { error: 'Version not found for this prompt.' },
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

  try {
    const config = resolveEvalProviderConfig(data, version.bundle);
    assertEvalCredentials(config);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Model configuration is invalid.' },
      { status: 400, headers }
    );
  }

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
    const providers = createEvalProviders(data, version.bundle, lease.providerRequest(signal));
    const existing = await listAttempts(userId, version.id);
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

    const { attempts, remainingRuns, quotaError } = await runPlannedVersionAttempts({
      userId,
      version,
      plan,
      providers,
      lease,
      signal,
      onAttemptSaved: async (attempt, completed) => {
        emit({ type: 'attempt', completed, total: plan.totalRuns, attempt });
      },
    });

    signal.throwIfAborted();
    const summary = summarizeAttempts(version.id, splitCases, attempts, data.runsPerCase);

    const { heldOutRunCount, heldOutWarning } =
      data.split === 'held_out'
        ? await logHeldOutRun({
            userId,
            promptId: data.promptId,
            versionId: version.id,
            lease,
          })
        : { heldOutRunCount: 0, heldOutWarning: false };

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
