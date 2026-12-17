import { and, asc, count, desc, eq, gt, inArray, max, sql, type InferSelectModel } from 'drizzle-orm';
import {
  splitTestCases as computeTestCaseSplit,
  type Attempt,
  type CompareReport,
  type CompareVerdict,
  type HeldOutRun,
  type HumanLabel,
  type HumanLabelValue,
  type JudgeCheck,
  type NewAttemptInput,
  type NewCompareReportInput,
  type NewHeldOutRunInput,
  type NewJudgeCheckInput,
  type NewTestCaseInput,
  type Prompt,
  type PromptBundle,
  type TestCase,
  type TestSplit,
  type Version,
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

export const RECENT_VERSIONS_LIMIT = 50;

type PromptRow = InferSelectModel<typeof prompts>;
type VersionRow = InferSelectModel<typeof versions>;
type TestCaseRow = InferSelectModel<typeof testCases>;
type AttemptRow = InferSelectModel<typeof attempts>;
type HumanLabelRow = InferSelectModel<typeof humanLabels>;
type JudgeCheckRow = InferSelectModel<typeof judgeChecks>;
type CompareReportRow = InferSelectModel<typeof compareReports>;
type HeldOutRunRow = InferSelectModel<typeof heldOutRuns>;

type DbClient = typeof db;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DbExecutor = DbClient | Tx;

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

function mapPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    currentVersionId: row.currentVersionId ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapVersion(row: VersionRow): Version {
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

function mapTestCase(row: TestCaseRow): TestCase {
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

function mapAttempt(row: AttemptRow): Attempt {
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

function mapHumanLabel(row: HumanLabelRow): HumanLabel {
  return {
    id: row.id,
    attemptId: row.attemptId,
    label: row.label,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapJudgeCheck(row: JudgeCheckRow): JudgeCheck {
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

function mapCompareReport(row: CompareReportRow): CompareReport {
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

function mapHeldOutRun(row: HeldOutRunRow): HeldOutRun {
  return {
    id: row.id,
    promptId: row.promptId,
    versionId: row.versionId,
    compareReportId: row.compareReportId ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function assertPromptOwned(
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

async function assertPromptsOwned(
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

async function fenceEvaluationWrite(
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

export async function getVersion(ownerId: string, id: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.id, id), eq(prompts.ownerId, ownerId)))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getVersionByNumber(
  ownerId: string,
  promptId: string,
  versionNumber: number
): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(
      and(
        eq(versions.promptId, promptId),
        eq(versions.versionNumber, versionNumber),
        eq(prompts.ownerId, ownerId)
      )
    )
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getLatestVersion(ownerId: string, promptId: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(versions.versionNumber))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getOldestVersion(ownerId: string, promptId: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(asc(versions.versionNumber))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function listVersions(
  ownerId: string,
  promptId: string,
  limit?: number
): Promise<Version[]> {
  const baseQuery = db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(versions.versionNumber));

  const rows = limit === undefined ? await baseQuery : await baseQuery.limit(limit);
  return rows.map((row) => mapVersion(row.version));
}

export async function countVersions(ownerId: string, promptId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)));

  return row?.count ?? 0;
}

async function insertNextVersion(
  tx: Tx,
  params: {
    ownerId: string;
    promptId: string;
    bundle: PromptBundle;
    commitMessage?: string | null;
    createdBy?: string;
  }
): Promise<Version> {
  await assertPromptOwned(params.ownerId, params.promptId, tx);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${params.promptId}))`);

  const [lastVersion] = await tx
    .select({ versionNumber: versions.versionNumber })
    .from(versions)
    .where(eq(versions.promptId, params.promptId))
    .orderBy(desc(versions.versionNumber))
    .limit(1);

  const nextVersionNumber = (lastVersion?.versionNumber ?? 0) + 1;

  const [created] = await tx
    .insert(versions)
    .values({
      promptId: params.promptId,
      versionNumber: nextVersionNumber,
      bundle: params.bundle,
      commitMessage: params.commitMessage ?? null,
      createdBy: params.createdBy ?? params.ownerId,
    })
    .returning();

  await tx
    .update(prompts)
    .set({ currentVersionId: created.id, updatedAt: new Date() })
    .where(eq(prompts.id, params.promptId));

  return mapVersion(created);
}

export async function createVersionRecord(
  ownerId: string,
  params: {
    promptId: string;
    bundle: PromptBundle;
    commitMessage?: string | null;
  }
): Promise<Version> {
  return db.transaction((tx) =>
    insertNextVersion(tx, {
      ownerId,
      promptId: params.promptId,
      bundle: params.bundle,
      commitMessage: params.commitMessage,
      createdBy: ownerId,
    })
  );
}

export async function restoreVersionRecord(
  ownerId: string,
  params: { promptId: string; versionId: string }
): Promise<Version> {
  return db.transaction(async (tx) => {
    await assertPromptOwned(ownerId, params.promptId, tx);

    const [versionToRestore] = await tx
      .select()
      .from(versions)
      .where(eq(versions.id, params.versionId))
      .limit(1);

    if (!versionToRestore) {
      throw new Error('Version not found');
    }

    if (versionToRestore.promptId !== params.promptId) {
      throw new Error('Version does not belong to this prompt');
    }

    return insertNextVersion(tx, {
      ownerId,
      promptId: params.promptId,
      bundle: versionToRestore.bundle,
      commitMessage: `Restored from v${versionToRestore.versionNumber}`,
      createdBy: ownerId,
    });
  });
}

export async function listTestCases(
  ownerId: string,
  promptId: string,
  split?: TestSplit
): Promise<TestCase[]> {
  const condition = split
    ? and(
        eq(testCases.promptId, promptId),
        eq(prompts.ownerId, ownerId),
        eq(testCases.split, split)
      )
    : and(eq(testCases.promptId, promptId), eq(prompts.ownerId, ownerId));

  const rows = await db
    .select({ testCase: testCases })
    .from(testCases)
    .innerJoin(prompts, eq(testCases.promptId, prompts.id))
    .where(condition)
    .orderBy(asc(testCases.createdAt));

  return rows.map((row) => mapTestCase(row.testCase));
}

export async function countTestCases(ownerId: string, promptId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(testCases)
    .innerJoin(prompts, eq(testCases.promptId, prompts.id))
    .where(and(eq(testCases.promptId, promptId), eq(prompts.ownerId, ownerId)));

  return row?.count ?? 0;
}

export async function createTestCaseRecord(
  ownerId: string,
  testCase: NewTestCaseInput
): Promise<TestCase> {
  return db.transaction(async (tx) => {
    await assertPromptOwned(ownerId, testCase.promptId, tx);

    const [created] = await tx
      .insert(testCases)
      .values({
        promptId: testCase.promptId,
        name: testCase.name,
        inputText: testCase.inputText,
        expectedCriteria: testCase.expectedCriteria,
        split: testCase.split ?? 'dev',
      })
      .returning();

    return mapTestCase(created);
  });
}

export async function bulkCreateTestCases(
  ownerId: string,
  items: NewTestCaseInput[]
): Promise<TestCase[]> {
  if (items.length === 0) return [];

  return db.transaction(async (tx) => {
    await assertPromptsOwned(
      ownerId,
      items.map((item) => item.promptId),
      tx
    );

    const created = await tx
      .insert(testCases)
      .values(
        items.map((item) => ({
          promptId: item.promptId,
          name: item.name,
          inputText: item.inputText,
          expectedCriteria: item.expectedCriteria,
          split: item.split ?? 'dev',
        }))
      )
      .returning();

    return created.map(mapTestCase);
  });
}

async function applyTestCaseSplitUpdates(
  tx: Tx,
  updates: ReadonlyArray<{ id: string; split: TestSplit }>
): Promise<void> {
  const devIds = updates.filter((u) => u.split === 'dev').map((u) => u.id);
  const heldOutIds = updates.filter((u) => u.split === 'held_out').map((u) => u.id);

  if (devIds.length > 0) {
    await tx.update(testCases).set({ split: 'dev' }).where(inArray(testCases.id, devIds));
  }
  if (heldOutIds.length > 0) {
    await tx.update(testCases).set({ split: 'held_out' }).where(inArray(testCases.id, heldOutIds));
  }
}

export async function updateTestCaseSplits(
  ownerId: string,
  updates: { id: string; split: TestSplit }[]
): Promise<void> {
  if (updates.length === 0) return;

  const splitById = new Map<string, TestSplit>();
  for (const update of updates) {
    splitById.set(update.id, update.split);
  }
  const uniqueIds = Array.from(splitById.keys());

  await db.transaction(async (tx) => {
    const ownedCases = await tx
      .select({ id: testCases.id })
      .from(testCases)
      .innerJoin(prompts, eq(testCases.promptId, prompts.id))
      .where(and(inArray(testCases.id, uniqueIds), eq(prompts.ownerId, ownerId)));

    if (ownedCases.length !== uniqueIds.length) {
      throw new Error('Test case not found or access denied');
    }

    await applyTestCaseSplitUpdates(
      tx,
      Array.from(splitById.entries(), ([id, split]) => ({ id, split }))
    );
  });
}

export async function splitTestCasesRecord(
  ownerId: string,
  params: { promptId: string; seed?: number; force?: boolean }
): Promise<{ devCount: number; heldOutCount: number; total: number }> {
  return db.transaction(async (tx) => {
    await assertPromptOwned(ownerId, params.promptId, tx);

    const lockKey = `split:${params.promptId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    const existing = await tx
      .select({ id: testCases.id, split: testCases.split })
      .from(testCases)
      .where(eq(testCases.promptId, params.promptId))
      .orderBy(asc(testCases.createdAt), asc(testCases.id));

    if (existing.some((tc) => tc.split === 'held_out') && !params.force) {
      throw new Error('Test cases have already been split');
    }

    const total = existing.length;
    if (total === 0) {
      return { devCount: 0, heldOutCount: 0, total: 0 };
    }

    const splitPlan = computeTestCaseSplit(existing, {
      seed: params.seed,
      force: params.force,
    });

    await applyTestCaseSplitUpdates(tx, splitPlan.updates);

    return {
      devCount: splitPlan.devCount,
      heldOutCount: splitPlan.heldOutCount,
      total,
    };
  });
}

export async function deleteTestCaseRecord(
  ownerId: string,
  id: string
): Promise<{ promptId: string }> {
  return db.transaction(async (tx) => {
    const [ownedCase] = await tx
      .select({ id: testCases.id, promptId: testCases.promptId })
      .from(testCases)
      .innerJoin(prompts, eq(testCases.promptId, prompts.id))
      .where(and(eq(testCases.id, id), eq(prompts.ownerId, ownerId)))
      .limit(1);

    if (!ownedCase) {
      throw new Error('Test case not found or access denied');
    }

    await tx.delete(testCases).where(eq(testCases.id, id));
    return { promptId: ownedCase.promptId };
  });
}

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
