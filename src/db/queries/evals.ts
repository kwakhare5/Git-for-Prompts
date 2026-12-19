import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import type {
  Attempt,
  CompareReport,
  HeldOutRun,
  HumanLabel,
  HumanLabelValue,
  JudgeCheck,
  NewCompareReportInput,
  NewHeldOutRunInput,
  NewJudgeCheckInput,
} from '@gfp/core';
import { db } from '@/db';
import {
  attempts,
  compareReports,
  heldOutRuns,
  humanLabels,
  judgeChecks,
  prompts,
  versions,
} from '@/db/schema';
import type { EvaluationLease } from '@/lib/eval-lease';
import {
  assertPromptOwned,
  fenceEvaluationWrite,
  mapAttempt,
  mapCompareReport,
  mapHeldOutRun,
  mapHumanLabel,
  mapJudgeCheck,
} from './shared';

export async function listHumanLabelsForPrompt(
  ownerId: string,
  promptId: string
): Promise<(HumanLabel & { attempt: Attempt })[]> {
  const rows = await db
    .select({ humanLabel: humanLabels, attempt: attempts })
    .from(humanLabels)
    .innerJoin(attempts, eq(humanLabels.attemptId, attempts.id))
    .innerJoin(versions, eq(attempts.versionId, versions.id))
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(prompts.id, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(humanLabels.createdAt));

  return rows.map((row) => ({
    ...mapHumanLabel(row.humanLabel),
    attempt: mapAttempt(row.attempt),
  }));
}

export async function upsertHumanLabel(
  ownerId: string,
  attemptId: string,
  label: HumanLabelValue,
  promptId?: string
): Promise<HumanLabel> {
  return db.transaction(async (tx) => {
    const condition = promptId
      ? and(
          eq(attempts.id, attemptId),
          eq(prompts.id, promptId),
          eq(prompts.ownerId, ownerId)
        )
      : and(eq(attempts.id, attemptId), eq(prompts.ownerId, ownerId));

    const [ownedAttempt] = await tx
      .select({ id: attempts.id })
      .from(attempts)
      .innerJoin(versions, eq(attempts.versionId, versions.id))
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(condition)
      .limit(1);

    if (!ownedAttempt) {
      throw new Error('Attempt not found or access denied');
    }

    const [upserted] = await tx
      .insert(humanLabels)
      .values({ attemptId, label })
      .onConflictDoUpdate({
        target: humanLabels.attemptId,
        set: { label, createdAt: new Date() },
      })
      .returning();

    return mapHumanLabel(upserted);
  });
}

export async function listJudgeChecks(ownerId: string, promptId: string): Promise<JudgeCheck[]> {
  const rows = await db
    .select({ judgeCheck: judgeChecks })
    .from(judgeChecks)
    .innerJoin(prompts, eq(judgeChecks.promptId, prompts.id))
    .where(and(eq(judgeChecks.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(judgeChecks.createdAt));

  return rows.map((row) => mapJudgeCheck(row.judgeCheck));
}

export async function getLatestJudgeCheck(
  ownerId: string,
  promptId: string,
  judgeModel?: string
): Promise<JudgeCheck | null> {
  const [row] = await db
    .select({ judgeCheck: judgeChecks })
    .from(judgeChecks)
    .innerJoin(prompts, eq(judgeChecks.promptId, prompts.id))
    .where(
      and(
        eq(judgeChecks.promptId, promptId),
        eq(prompts.ownerId, ownerId),
        judgeModel === undefined ? undefined : eq(judgeChecks.judgeModel, judgeModel),
        judgeModel === undefined ? undefined : gt(judgeChecks.sampleSize, 0)
      )
    )
    .orderBy(desc(judgeChecks.createdAt))
    .limit(1);

  return row ? mapJudgeCheck(row.judgeCheck) : null;
}

export async function insertJudgeCheck(
  ownerId: string,
  check: NewJudgeCheckInput,
  lease?: EvaluationLease
): Promise<JudgeCheck> {
  return db.transaction(async (tx) => {
    if (lease) await fenceEvaluationWrite(ownerId, check.promptId, lease, tx);
    else await assertPromptOwned(ownerId, check.promptId, tx);

    const [created] = await tx
      .insert(judgeChecks)
      .values({
        promptId: check.promptId,
        judgeModel: check.judgeModel,
        sampleSize: check.sampleSize,
        rawAgreement: check.rawAgreement,
        cohensKappa: check.cohensKappa,
        orderSwapFlipRate: check.orderSwapFlipRate,
        tokensIn: check.tokensIn,
        tokensOut: check.tokensOut,
        durationMs: check.durationMs,
      })
      .returning();

    return mapJudgeCheck(created);
  });
}

export async function listCompareReports(
  ownerId: string,
  promptId: string
): Promise<CompareReport[]> {
  const rows = await db
    .select({ compareReport: compareReports })
    .from(compareReports)
    .innerJoin(prompts, eq(compareReports.promptId, prompts.id))
    .where(and(eq(compareReports.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(compareReports.createdAt));

  return rows.map((row) => mapCompareReport(row.compareReport));
}

export async function insertCompareReport(
  ownerId: string,
  report: NewCompareReportInput,
  lease?: EvaluationLease
): Promise<CompareReport> {
  return db.transaction(async (tx) => {
    if (lease) await fenceEvaluationWrite(ownerId, report.promptId, lease, tx);
    else await assertPromptOwned(ownerId, report.promptId, tx);

    const uniqueVersionIds = [...new Set([report.versionAId, report.versionBId])];
    const promptVersions = await tx
      .select({ id: versions.id })
      .from(versions)
      .where(and(inArray(versions.id, uniqueVersionIds), eq(versions.promptId, report.promptId)));

    if (promptVersions.length !== uniqueVersionIds.length) {
      throw new Error('Prompt not found or access denied');
    }

    const [created] = await tx
      .insert(compareReports)
      .values({
        promptId: report.promptId,
        versionAId: report.versionAId,
        versionBId: report.versionBId,
        split: report.split,
        runsPerCase: report.runsPerCase,
        verdict: report.verdict,
        gapPoints: report.gapPoints,
        ciLow: report.ciLow,
        ciHigh: report.ciHigh,
        errorRateA: report.errorRateA,
        errorRateB: report.errorRateB,
        totalTokensIn: report.totalTokensIn,
        totalTokensOut: report.totalTokensOut,
        totalDurationMs: report.totalDurationMs,
        weakJudgeWarning: report.weakJudgeWarning,
      })
      .returning();

    return mapCompareReport(created);
  });
}

export async function listHeldOutRuns(ownerId: string, promptId: string): Promise<HeldOutRun[]> {
  const rows = await db
    .select({ heldOutRun: heldOutRuns })
    .from(heldOutRuns)
    .innerJoin(prompts, eq(heldOutRuns.promptId, prompts.id))
    .where(and(eq(heldOutRuns.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(heldOutRuns.createdAt));

  return rows.map((row) => mapHeldOutRun(row.heldOutRun));
}

export async function insertHeldOutRun(
  ownerId: string,
  run: NewHeldOutRunInput,
  lease?: EvaluationLease
): Promise<HeldOutRun> {
  return db.transaction(async (tx) => {
    if (lease) await fenceEvaluationWrite(ownerId, run.promptId, lease, tx);
    else await assertPromptOwned(ownerId, run.promptId, tx);

    const [promptVersion] = await tx
      .select({ id: versions.id })
      .from(versions)
      .where(and(eq(versions.id, run.versionId), eq(versions.promptId, run.promptId)))
      .limit(1);

    if (!promptVersion) {
      throw new Error('Prompt not found or access denied');
    }

    if (run.compareReportId) {
      const [promptReport] = await tx
        .select({ id: compareReports.id })
        .from(compareReports)
        .where(
          and(
            eq(compareReports.id, run.compareReportId),
            eq(compareReports.promptId, run.promptId)
          )
        )
        .limit(1);

      if (!promptReport) {
        throw new Error('Prompt not found or access denied');
      }
    }

    const [created] = await tx
      .insert(heldOutRuns)
      .values({
        promptId: run.promptId,
        versionId: run.versionId,
        compareReportId: run.compareReportId,
      })
      .returning();

    return mapHeldOutRun(created);
  });
}
