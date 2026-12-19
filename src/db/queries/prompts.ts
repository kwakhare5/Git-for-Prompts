import { and, desc, eq, inArray } from 'drizzle-orm';
import type { CompareVerdict, Prompt } from '@gfp/core';
import { db } from '@/db';
import {
  attempts,
  compareReports,
  heldOutRuns,
  judgeChecks,
  prompts,
  versions,
} from '@/db/schema';
import { mapPrompt } from './shared';

type DashboardPromptSummary = Prompt & {
  versionCount: number;
  testsPassed: number;
  testsFailed: number;
  testsError: number;
  testsTotal: number;
  latestVerdict: CompareVerdict | null;
};

type DashboardOverviewStats = {
  nonErrorPassRate: string;
  nonErrorPassed: number;
  nonErrorTotal: number;
  latestJudgeKappa: number | null;
  heldOutRunCount: number;
  totalAttempts: number;
  totalTokens: number | null;
};

export async function getPrompt(ownerId: string, id: string): Promise<Prompt | null> {
  const [row] = await db
    .select()
    .from(prompts)
    .where(and(eq(prompts.id, id), eq(prompts.ownerId, ownerId)))
    .limit(1);

  return row ? mapPrompt(row) : null;
}

export async function getPromptByName(ownerId: string, name: string): Promise<Prompt | null> {
  const [row] = await db
    .select()
    .from(prompts)
    .where(and(eq(prompts.name, name), eq(prompts.ownerId, ownerId)))
    .limit(1);

  return row ? mapPrompt(row) : null;
}

export async function createPromptRecord(
  ownerId: string,
  input: { name: string; description?: string | null; currentVersionId?: string | null }
): Promise<Prompt> {
  const [created] = await db
    .insert(prompts)
    .values({
      name: input.name,
      description: input.description ?? null,
      currentVersionId: input.currentVersionId ?? null,
      ownerId,
    })
    .returning();

  return mapPrompt(created);
}

export async function deletePromptRecord(ownerId: string, promptId: string): Promise<Prompt> {
  const [deleted] = await db
    .delete(prompts)
    .where(and(eq(prompts.id, promptId), eq(prompts.ownerId, ownerId)))
    .returning();

  if (!deleted) {
    throw new Error('Prompt not found or access denied');
  }

  return mapPrompt(deleted);
}

export async function listPromptsForDashboard(ownerId: string): Promise<{
  promptsWithStats: DashboardPromptSummary[];
  stats: DashboardOverviewStats;
}> {
  const userPrompts = await db
    .select()
    .from(prompts)
    .where(eq(prompts.ownerId, ownerId))
    .orderBy(desc(prompts.updatedAt));

  if (userPrompts.length === 0) {
    return {
      promptsWithStats: [],
      stats: {
        nonErrorPassRate: '—',
        nonErrorPassed: 0,
        nonErrorTotal: 0,
        latestJudgeKappa: null,
        heldOutRunCount: 0,
        totalAttempts: 0,
        totalTokens: null,
      },
    };
  }

  const promptIds = userPrompts.map((p) => p.id);

  const [promptVersions, userJudgeChecks, userCompareReports, userHeldOutRuns] = await Promise.all([
    db
      .select({
        id: versions.id,
        promptId: versions.promptId,
        versionNumber: versions.versionNumber,
      })
      .from(versions)
      .where(inArray(versions.promptId, promptIds))
      .orderBy(desc(versions.versionNumber)),
    db
      .select({
        promptId: judgeChecks.promptId,
        cohensKappa: judgeChecks.cohensKappa,
        createdAt: judgeChecks.createdAt,
      })
      .from(judgeChecks)
      .where(inArray(judgeChecks.promptId, promptIds))
      .orderBy(desc(judgeChecks.createdAt)),
    db
      .select({
        promptId: compareReports.promptId,
        verdict: compareReports.verdict,
        createdAt: compareReports.createdAt,
      })
      .from(compareReports)
      .where(inArray(compareReports.promptId, promptIds))
      .orderBy(desc(compareReports.createdAt)),
    db
      .select({ id: heldOutRuns.id })
      .from(heldOutRuns)
      .where(inArray(heldOutRuns.promptId, promptIds)),
  ]);

  const versionCountMap = new Map<string, number>();
  const latestVersionByPrompt = new Map<string, string>();
  const validVersionIds = new Set<string>();

  for (const v of promptVersions) {
    validVersionIds.add(v.id);
    versionCountMap.set(v.promptId, (versionCountMap.get(v.promptId) ?? 0) + 1);
    if (!latestVersionByPrompt.has(v.promptId)) {
      latestVersionByPrompt.set(v.promptId, v.id);
    }
  }

  const targetVersionByPrompt = new Map<string, string>();
  const targetVersionIdSet = new Set<string>();

  for (const prompt of userPrompts) {
    const candidate =
      prompt.currentVersionId && validVersionIds.has(prompt.currentVersionId)
        ? prompt.currentVersionId
        : latestVersionByPrompt.get(prompt.id);

    if (candidate) {
      targetVersionByPrompt.set(prompt.id, candidate);
      targetVersionIdSet.add(candidate);
    }
  }

  const latestVerdictByPrompt = new Map<string, CompareVerdict>();
  for (const report of userCompareReports) {
    if (!latestVerdictByPrompt.has(report.promptId)) {
      latestVerdictByPrompt.set(report.promptId, report.verdict);
    }
  }

  const statsByTargetVersion = new Map<
    string,
    { passed: number; failed: number; error: number; total: number }
  >();

  let totalAttempts = 0;
  let summedTokens = 0;
  let hasKnownTokens = false;

  const allVersionIds = [...validVersionIds];
  if (allVersionIds.length > 0) {
    const allAttempts = await db
      .select({
        versionId: attempts.versionId,
        status: attempts.status,
        execTokensIn: attempts.execTokensIn,
        execTokensOut: attempts.execTokensOut,
        judgeTokensIn: attempts.judgeTokensIn,
        judgeTokensOut: attempts.judgeTokensOut,
      })
      .from(attempts)
      .where(inArray(attempts.versionId, allVersionIds));

    totalAttempts = allAttempts.length;

    for (const attempt of allAttempts) {
      const tokenParts = [
        attempt.execTokensIn,
        attempt.execTokensOut,
        attempt.judgeTokensIn,
        attempt.judgeTokensOut,
      ];
      for (const part of tokenParts) {
        if (typeof part === 'number' && Number.isFinite(part)) {
          summedTokens += part;
          hasKnownTokens = true;
        }
      }

      if (!targetVersionIdSet.has(attempt.versionId)) continue;

      const current = statsByTargetVersion.get(attempt.versionId) ?? {
        passed: 0,
        failed: 0,
        error: 0,
        total: 0,
      };
      current.total += 1;
      if (attempt.status === 'pass') {
        current.passed += 1;
      } else if (attempt.status === 'fail') {
        current.failed += 1;
      } else {
        current.error += 1;
      }
      statsByTargetVersion.set(attempt.versionId, current);
    }
  }

  const promptsWithStats: DashboardPromptSummary[] = userPrompts.map((prompt) => {
    const targetVersionId = targetVersionByPrompt.get(prompt.id);
    const attemptStats = targetVersionId ? statsByTargetVersion.get(targetVersionId) : undefined;
    return {
      ...mapPrompt(prompt),
      versionCount: versionCountMap.get(prompt.id) ?? 0,
      testsPassed: attemptStats?.passed ?? 0,
      testsFailed: attemptStats?.failed ?? 0,
      testsError: attemptStats?.error ?? 0,
      testsTotal: attemptStats?.total ?? 0,
      latestVerdict: latestVerdictByPrompt.get(prompt.id) ?? null,
    };
  });

  const nonErrorPassed = promptsWithStats.reduce((acc, p) => acc + p.testsPassed, 0);
  const nonErrorTotal = promptsWithStats.reduce(
    (acc, p) => acc + p.testsPassed + p.testsFailed,
    0
  );
  const nonErrorPassRate =
    nonErrorTotal > 0 ? `${Math.round((nonErrorPassed / nonErrorTotal) * 100)}%` : '—';

  return {
    promptsWithStats,
    stats: {
      nonErrorPassRate,
      nonErrorPassed,
      nonErrorTotal,
      latestJudgeKappa: userJudgeChecks[0]?.cohensKappa ?? null,
      heldOutRunCount: userHeldOutRuns.length,
      totalAttempts,
      totalTokens: hasKnownTokens ? summedTokens : null,
    },
  };
}
