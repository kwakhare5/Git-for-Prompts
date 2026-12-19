import { and, asc, eq, max, sql } from 'drizzle-orm';
import type { Attempt, NewAttemptInput } from '@gfp/core';
import { db } from '@/db';
import { attempts, prompts, testCases, versions } from '@/db/schema';
import type { EvaluationLease } from '@/lib/eval-lease';
import { fenceEvaluationWrite, mapAttempt } from './shared';

export async function listAttempts(
  ownerId: string,
  versionId: string,
  testCaseId?: string
): Promise<Attempt[]> {
  const condition = testCaseId
    ? and(
        eq(attempts.versionId, versionId),
        eq(attempts.testCaseId, testCaseId),
        eq(prompts.ownerId, ownerId)
      )
    : and(eq(attempts.versionId, versionId), eq(prompts.ownerId, ownerId));

  const rows = await db
    .select({ attempt: attempts })
    .from(attempts)
    .innerJoin(versions, eq(attempts.versionId, versions.id))
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(condition)
    .orderBy(asc(attempts.runNumber), asc(attempts.createdAt));

  return rows.map((row) => mapAttempt(row.attempt));
}

export async function appendEvaluationAttempt(
  ownerId: string,
  item: NewAttemptInput,
  lease?: EvaluationLease
): Promise<Attempt> {
  return db.transaction(async (tx) => {
    const [ownedVersion] = await tx
      .select({ id: versions.id, promptId: versions.promptId })
      .from(versions)
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(and(eq(versions.id, item.versionId), eq(prompts.ownerId, ownerId)))
      .limit(1);

    if (!ownedVersion) {
      throw new Error('Prompt not found or access denied');
    }

    if (lease) {
      await fenceEvaluationWrite(ownerId, ownedVersion.promptId, lease, tx);
    }

    const [ownedTestCase] = await tx
      .select({ id: testCases.id, promptId: testCases.promptId })
      .from(testCases)
      .innerJoin(prompts, eq(testCases.promptId, prompts.id))
      .where(and(eq(testCases.id, item.testCaseId), eq(prompts.ownerId, ownerId)))
      .limit(1);

    if (!ownedTestCase) {
      throw new Error('Test case not found or access denied');
    }

    if (ownedVersion.promptId !== ownedTestCase.promptId) {
      throw new Error('Test case does not belong to prompt');
    }

    const scope = `eval-attempt:${item.versionId}:${item.testCaseId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scope}))`);
    const [latest] = await tx
      .select({ runNumber: max(attempts.runNumber) })
      .from(attempts)
      .where(and(eq(attempts.versionId, item.versionId), eq(attempts.testCaseId, item.testCaseId)));

    const nextRunNumber = Math.max(item.runNumber, (latest?.runNumber ?? 0) + 1);

    const [inserted] = await tx
      .insert(attempts)
      .values({
        versionId: item.versionId,
        testCaseId: item.testCaseId,
        runNumber: nextRunNumber,
        status: item.status,
        actualOutput: item.actualOutput,
        judgeReason: item.judgeReason,
        errorMessage: item.errorMessage,
        execModel: item.execModel,
        judgeModel: item.judgeModel,
        execTokensIn: item.execTokensIn,
        execTokensOut: item.execTokensOut,
        judgeTokensIn: item.judgeTokensIn,
        judgeTokensOut: item.judgeTokensOut,
        execDurationMs: item.execDurationMs,
        judgeDurationMs: item.judgeDurationMs,
      })
      .returning();

    return mapAttempt(inserted);
  });
}
