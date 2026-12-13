import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  computeFlipRate,
  computeJudgeAgreement,
  evaluateJudgeCalibrationItem,
  modelIdentity,
  sumNullable,
  type AttemptStatus,
  type EvaluationQuota,
  type HumanLabelValue,
} from '@gfp/core';
import { assertEvalCredentials, createEvalProviders, providerOverrideSchema, resolveEvalProviderConfig } from '@/lib/ai-provider';
import {
  authorizeEvalRequest, withEvaluationLease, type AuthorizedEvalContext, type EvalStreamHandler,
} from '@/lib/eval-server';
import type { EvaluationLease } from '@/lib/eval-lease';

export const dynamic = 'force-dynamic';

const judgeCheckRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
  })
  .merge(providerOverrideSchema);

export async function POST(req: NextRequest) {
  const auth = await authorizeEvalRequest(req, judgeCheckRequestSchema);
  if (!auth.ok) return auth.response;

  return withEvaluationLease(req, auth.data.promptId, auth.headers, (lease) => prepareJudgeCheck(auth, lease));
}

async function prepareJudgeCheck(
  { storage, data, headers }: Extract<AuthorizedEvalContext<z.infer<typeof judgeCheckRequestSchema>>, { ok: true }>,
  lease: EvaluationLease,
): Promise<Response | EvalStreamHandler> {
  const [labeled, allCases] = await Promise.all([
    storage.listHumanLabelsForPrompt(data.promptId),
    storage.listTestCases(data.promptId),
  ]);

  const caseById = new Map(allCases.map((tc) => [tc.id, tc]));
  const validItems = labeled
    .map((entry) => ({
      entry,
      testCase: caseById.get(entry.attempt.testCaseId),
    }))
    .filter(
      (item): item is { entry: (typeof labeled)[number]; testCase: (typeof allCases)[number] } =>
        Boolean(item.testCase && item.entry.attempt.actualOutput !== null)
    );

  if (validItems.length === 0) {
    return NextResponse.json(
      { error: 'No human-labeled model outputs found. Label some attempts first.' },
      { status: 400, headers }
    );
  }

  let judgeModel: string;
  try {
    const config = resolveEvalProviderConfig(data);
    assertEvalCredentials(config, ['judge']);
    judgeModel = modelIdentity(config.judge);
    if (judgeModel.length > 255) {
      throw new Error('Judge provider and model must fit within 255 characters.');
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Judge configuration is invalid.' },
      { status: 400, headers }
    );
  }

  return async (emit, signal) => {
    const providers = createEvalProviders(data, null, lease.providerRequest(signal));
    const total = validItems.length;
    emit({
      type: 'start',
      total,
      judgeModel,
    });

    interface ItemEvalResult {
      attemptId: string;
      testCaseName: string;
      humanLabel: HumanLabelValue;
      normalStatus: AttemptStatus;
      orderSwapStatus: AttemptStatus;
      repeatStatus: AttemptStatus;
      normalReason: string | null;
      tokensIn: number | null;
      tokensOut: number | null;
      durationMs: number | null;
      judgeModel: string | null;
    }

    const details: ItemEvalResult[] = [];
    const tokensInList: (number | null)[] = [];
    const tokensOutList: (number | null)[] = [];
    const durationList: (number | null)[] = [];
    const quota: EvaluationQuota = {};

    for (let i = 0; i < validItems.length; i += 1) {
      const { entry, testCase } = validItems[i];
      const { normal, orderSwap, repeat } = await evaluateJudgeCalibrationItem({
        inputText: testCase.inputText,
        actualOutput: entry.attempt.actualOutput ?? '',
        expectedCriteria: testCase.expectedCriteria,
        judgeProvider: providers.judgeProvider,
        expectedJudge: providers.config.judge,
        quota,
        signal,
      });

      tokensInList.push(normal.tokensIn, orderSwap.tokensIn, repeat.tokensIn);
      tokensOutList.push(normal.tokensOut, orderSwap.tokensOut, repeat.tokensOut);
      durationList.push(normal.durationMs, orderSwap.durationMs, repeat.durationMs);

      details.push({
        attemptId: entry.attemptId,
        testCaseName: testCase.name,
        humanLabel: entry.label,
        normalStatus: normal.status,
        orderSwapStatus: orderSwap.status,
        repeatStatus: repeat.status,
        normalReason: normal.reason ?? normal.errorMessage,
        tokensIn: sumNullable([normal.tokensIn, orderSwap.tokensIn, repeat.tokensIn]),
        tokensOut: sumNullable([normal.tokensOut, orderSwap.tokensOut, repeat.tokensOut]),
        durationMs: sumNullable([normal.durationMs, orderSwap.durationMs, repeat.durationMs]),
        judgeModel: normal.judgeModel,
      });

      emit({
        type: 'progress',
        completed: i + 1,
        total,
        attemptId: entry.attemptId,
      });
    }

    const agreement = computeJudgeAgreement(
      details.map((d) => ({ human: d.humanLabel, judge: d.normalStatus }))
    );
    if (agreement.sampleSize === 0) {
      const reason = details[0]?.normalReason;
      throw new Error(
        `No valid agreement pairs (${agreement.errorCount} excluded for judge errors).${reason ? ` ${reason}` : ''}`
      );
    }
    const orderSwap = computeFlipRate(
      details.map((d) => ({ baseline: d.normalStatus, comparison: d.orderSwapStatus }))
    );
    const repeat = computeFlipRate(
      details.map((d) => ({ baseline: d.normalStatus, comparison: d.repeatStatus }))
    );

    const tokensIn = sumNullable(tokensInList);
    const tokensOut = sumNullable(tokensOutList);
    const durationMs = sumNullable(durationList);

    signal.throwIfAborted();
    const judgeCheck = await storage.insertJudgeCheck({
      promptId: data.promptId,
      judgeModel,
      sampleSize: agreement.sampleSize,
      rawAgreement: agreement.rawAgreement,
      cohensKappa: agreement.cohensKappa,
      orderSwapFlipRate: orderSwap.flipRate,
      repeatFlipRate: repeat.flipRate,
      tokensIn,
      tokensOut,
      durationMs,
    }, lease);

    emit({
      type: 'done',
      judgeCheck,
      details: {
        agreement,
        orderSwap,
        repeat,
        usage: {
          calls: tokensInList.length,
          tokensInKnown: tokensInList.filter((value) => value !== null).length,
          tokensOutKnown: tokensOutList.filter((value) => value !== null).length,
        },
        items: details,
      },
    });
  };
}
