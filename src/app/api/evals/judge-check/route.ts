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
import {
  insertJudgeCheck,
  listHumanLabelsForPrompt,
  listTestCases,
} from '@/db/queries';
import {
  assertEvalCredentials,
  createEvalProviders,
  providerOverrideSchema,
  resolveEvalProviderConfig,
} from '@/lib/ai-provider';
import { authorizeEvalRequest, withEvaluationLease } from '@/lib/eval-server';

export const dynamic = 'force-dynamic';

const judgeCheckRequestSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
  })
  .merge(providerOverrideSchema);

export async function POST(req: NextRequest) {
  const auth = await authorizeEvalRequest(req, judgeCheckRequestSchema);
  if (!auth.ok) return auth.response;

  const { userId, data, headers } = auth;
  const [labeled, allCases] = await Promise.all([
    listHumanLabelsForPrompt(userId, data.promptId),
    listTestCases(userId, data.promptId),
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
      { error: 'No labelled outputs found. Label some attempts first.' },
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

  return withEvaluationLease(req, data.promptId, headers, (lease) => async (emit, signal) => {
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
      const { normal, orderSwap } = await evaluateJudgeCalibrationItem({
        inputText: testCase.inputText,
        actualOutput: entry.attempt.actualOutput ?? '',
        expectedCriteria: testCase.expectedCriteria,
        judgeProvider: providers.judgeProvider,
        expectedJudge: providers.config.judge,
        quota,
        signal,
      });

      tokensInList.push(normal.tokensIn, orderSwap.tokensIn);
      tokensOutList.push(normal.tokensOut, orderSwap.tokensOut);
      durationList.push(normal.durationMs, orderSwap.durationMs);

      details.push({
        attemptId: entry.attemptId,
        testCaseName: testCase.name,
        humanLabel: entry.label,
        normalStatus: normal.status,
        orderSwapStatus: orderSwap.status,
        normalReason: normal.reason ?? normal.errorMessage,
        tokensIn: sumNullable([normal.tokensIn, orderSwap.tokensIn]),
        tokensOut: sumNullable([normal.tokensOut, orderSwap.tokensOut]),
        durationMs: sumNullable([normal.durationMs, orderSwap.durationMs]),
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

    const tokensIn = sumNullable(tokensInList);
    const tokensOut = sumNullable(tokensOutList);
    const durationMs = sumNullable(durationList);

    signal.throwIfAborted();
    const judgeCheck = await insertJudgeCheck(
      userId,
      {
        promptId: data.promptId,
        judgeModel,
        sampleSize: agreement.sampleSize,
        rawAgreement: agreement.rawAgreement,
        cohensKappa: agreement.cohensKappa,
        orderSwapFlipRate: orderSwap.flipRate,
        tokensIn,
        tokensOut,
        durationMs,
      },
      lease
    );

    emit({
      type: 'done',
      judgeCheck,
      details: {
        agreement,
        orderSwap,
        usage: {
          calls: tokensInList.length,
          tokensInKnown: tokensInList.filter((value) => value !== null).length,
          tokensOutKnown: tokensOutList.filter((value) => value !== null).length,
        },
        items: details,
      },
    });
  });
}
