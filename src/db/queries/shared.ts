import { and, eq, inArray, type InferSelectModel } from 'drizzle-orm';
import type {
  Attempt,
  CompareReport,
  HeldOutRun,
  HumanLabel,
  JudgeCheck,
  Prompt,
  TestCase,
  Version,
} from '@gfp/core';
import { db } from '@/db';
import {
  attempts,
  compareReports,
  heldOutRuns,
  humanLabels,
  judgeChecks,
  prompts,
  testCases,
  versions,
} from '@/db/schema';
import type { EvaluationLease } from '@/lib/eval-lease';

export type PromptRow = InferSelectModel<typeof prompts>;
export type VersionRow = InferSelectModel<typeof versions>;
export type TestCaseRow = InferSelectModel<typeof testCases>;
export type AttemptRow = InferSelectModel<typeof attempts>;
export type HumanLabelRow = InferSelectModel<typeof humanLabels>;
export type JudgeCheckRow = InferSelectModel<typeof judgeChecks>;
export type CompareReportRow = InferSelectModel<typeof compareReports>;
export type HeldOutRunRow = InferSelectModel<typeof heldOutRuns>;

export type DbClient = typeof db;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbExecutor = DbClient | Tx;

export function mapPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    currentVersionId: row.currentVersionId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapVersion(row: VersionRow): Version {
  return {
    id: row.id,
    promptId: row.promptId,
    versionNumber: row.versionNumber,
    bundle: row.bundle,
    commitMessage: row.commitMessage ?? null,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapTestCase(row: TestCaseRow): TestCase {
  return {
    id: row.id,
    promptId: row.promptId,
    name: row.name,
    inputText: row.inputText,
    expectedCriteria: row.expectedCriteria,
    split: row.split,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapAttempt(row: AttemptRow): Attempt {
  return {
    id: row.id,
    versionId: row.versionId,
    testCaseId: row.testCaseId,
    runNumber: row.runNumber,
    status: row.status,
    actualOutput: row.actualOutput ?? null,
    judgeReason: row.judgeReason ?? null,
    errorMessage: row.errorMessage ?? null,
    execModel: row.execModel ?? null,
    judgeModel: row.judgeModel ?? null,
    execTokensIn: row.execTokensIn ?? null,
    execTokensOut: row.execTokensOut ?? null,
    judgeTokensIn: row.judgeTokensIn ?? null,
    judgeTokensOut: row.judgeTokensOut ?? null,
    execDurationMs: row.execDurationMs ?? null,
    judgeDurationMs: row.judgeDurationMs ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapHumanLabel(row: HumanLabelRow): HumanLabel {
  return {
    id: row.id,
    attemptId: row.attemptId,
    label: row.label,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapJudgeCheck(row: JudgeCheckRow): JudgeCheck {
  return {
    id: row.id,
    promptId: row.promptId,
    judgeModel: row.judgeModel,
    sampleSize: row.sampleSize,
    rawAgreement: row.rawAgreement,
    cohensKappa: row.cohensKappa,
    orderSwapFlipRate: row.orderSwapFlipRate,
    tokensIn: row.tokensIn ?? null,
    tokensOut: row.tokensOut ?? null,
    durationMs: row.durationMs ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapCompareReport(row: CompareReportRow): CompareReport {
  return {
    id: row.id,
    promptId: row.promptId,
    versionAId: row.versionAId,
    versionBId: row.versionBId,
    split: row.split,
    runsPerCase: row.runsPerCase,
    verdict: row.verdict,
    gapPoints: row.gapPoints,
    ciLow: row.ciLow,
    ciHigh: row.ciHigh,
    errorRateA: row.errorRateA,
    errorRateB: row.errorRateB,
    totalTokensIn: row.totalTokensIn ?? null,
    totalTokensOut: row.totalTokensOut ?? null,
    totalDurationMs: row.totalDurationMs ?? null,
    weakJudgeWarning: row.weakJudgeWarning,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapHeldOutRun(row: HeldOutRunRow): HeldOutRun {
  return {
    id: row.id,
    promptId: row.promptId,
    versionId: row.versionId,
    compareReportId: row.compareReportId ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function assertPromptOwned(
  ownerId: string,
  promptId: string,
  executor: DbExecutor = db,
  lockForLease = false
): Promise<void> {
  const query = executor
    .select({ id: prompts.id })
    .from(prompts)
    .where(and(eq(prompts.id, promptId), eq(prompts.ownerId, ownerId)))
    .limit(1);
  const [owned] = await (lockForLease ? query.for('key share') : query);

  if (!owned) {
    throw new Error('Prompt not found or access denied');
  }
}

export async function assertPromptsOwned(
  ownerId: string,
  promptIds: string[],
  executor: DbExecutor = db
): Promise<void> {
  const uniqueIds = [...new Set(promptIds)];
  if (uniqueIds.length === 0) return;

  const ownedRows = await executor
    .select({ id: prompts.id })
    .from(prompts)
    .where(and(inArray(prompts.id, uniqueIds), eq(prompts.ownerId, ownerId)));

  if (ownedRows.length !== uniqueIds.length) {
    throw new Error('Prompt not found or access denied');
  }
}

export async function fenceEvaluationWrite(
  ownerId: string,
  promptId: string,
  lease: EvaluationLease,
  tx: Tx
): Promise<void> {
  if (lease.promptId !== promptId) {
    throw new Error('Evaluation lease belongs to another prompt.');
  }
  await assertPromptOwned(ownerId, promptId, tx, true);
  await lease.renew(tx);
}
