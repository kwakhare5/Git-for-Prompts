import { and, asc, desc, eq, gt, inArray, max, sql, type InferSelectModel } from 'drizzle-orm';
import type {
  Attempt,
  CompareReport,
  HeldOutRun,
  HumanLabel,
  HumanLabelValue,
  JudgeCheck,
  NewAttemptInput,
  NewCompareReportInput,
  NewHeldOutRunInput,
  NewJudgeCheckInput,
  NewTestCaseInput,
  Prompt,
  StorageAdapter,
  TestCase,
  TestSplit,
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
import { insertNextVersion } from '@/lib/actions/versions';
import type { EvaluationLease } from '@/lib/eval-lease';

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
    content: row.content,
    bundle: row.bundle ?? null,
    commitMessage: row.commitMessage ?? null,
    variables: row.variables ?? [],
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
    repeatFlipRate: row.repeatFlipRate,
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

export class PostgresStorageAdapter implements StorageAdapter {
  constructor(
    private readonly ownerId: string,
    private readonly database: DbClient = db
  ) {}

  private async assertPromptOwned(
    promptId: string,
    executor: DbExecutor = this.database,
    lockForLease = false,
  ): Promise<void> {
    const query = executor
      .select({ id: prompts.id })
      .from(prompts)
      .where(and(eq(prompts.id, promptId), eq(prompts.ownerId, this.ownerId)))
      .limit(1);
    const [owned] = await (lockForLease ? query.for('key share') : query);

    if (!owned) {
      throw new Error('Prompt not found or access denied');
    }
  }

  private async assertPromptsOwned(
    promptIds: string[],
    executor: DbExecutor = this.database
  ): Promise<void> {
    const uniqueIds = [...new Set(promptIds)];
    if (uniqueIds.length === 0) return;

    const ownedRows = await executor
      .select({ id: prompts.id })
      .from(prompts)
      .where(and(inArray(prompts.id, uniqueIds), eq(prompts.ownerId, this.ownerId)));

    if (ownedRows.length !== uniqueIds.length) {
      throw new Error('Prompt not found or access denied');
    }
  }

  // ── Prompts ────────────────────────────────────────────────────────────────

  async getPrompt(id: string): Promise<Prompt | null> {
    const [row] = await this.database
      .select()
      .from(prompts)
      .where(and(eq(prompts.id, id), eq(prompts.ownerId, this.ownerId)))
      .limit(1);

    return row ? mapPrompt(row) : null;
  }

  async getPromptByName(name: string): Promise<Prompt | null> {
    const [row] = await this.database
      .select()
      .from(prompts)
      .where(and(eq(prompts.name, name), eq(prompts.ownerId, this.ownerId)))
      .limit(1);

    return row ? mapPrompt(row) : null;
  }

  async listPrompts(): Promise<Prompt[]> {
    const rows = await this.database
      .select()
      .from(prompts)
      .where(eq(prompts.ownerId, this.ownerId))
      .orderBy(desc(prompts.updatedAt));

    return rows.map(mapPrompt);
  }

  async createPrompt(
    prompt: Omit<Prompt, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Prompt> {
    const [created] = await this.database
      .insert(prompts)
      .values({
        name: prompt.name,
        description: prompt.description ?? null,
        currentVersionId: prompt.currentVersionId ?? null,
        ownerId: this.ownerId,
      })
      .returning();

    return mapPrompt(created);
  }

  // ── Versions ───────────────────────────────────────────────────────────────

  async getVersion(id: string): Promise<Version | null> {
    const [row] = await this.database
      .select({ version: versions })
      .from(versions)
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(and(eq(versions.id, id), eq(prompts.ownerId, this.ownerId)))
      .limit(1);

    return row ? mapVersion(row.version) : null;
  }

  async getVersionByNumber(promptId: string, versionNumber: number): Promise<Version | null> {
    const [row] = await this.database
      .select({ version: versions })
      .from(versions)
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(
        and(
          eq(versions.promptId, promptId),
          eq(versions.versionNumber, versionNumber),
          eq(prompts.ownerId, this.ownerId)
        )
      )
      .limit(1);

    return row ? mapVersion(row.version) : null;
  }

  async getLatestVersion(promptId: string): Promise<Version | null> {
    const [row] = await this.database
      .select({ version: versions })
      .from(versions)
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(versions.versionNumber))
      .limit(1);

    return row ? mapVersion(row.version) : null;
  }

  async listVersions(promptId: string): Promise<Version[]> {
    const rows = await this.database
      .select({ version: versions })
      .from(versions)
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(versions.versionNumber));

    return rows.map((row) => mapVersion(row.version));
  }

  async insertVersion(version: Omit<Version, 'id' | 'createdAt'>): Promise<Version> {
    return this.database.transaction(async (tx) => {
      await this.assertPromptOwned(version.promptId, tx);

      const created = await insertNextVersion(tx, {
        promptId: version.promptId,
        content: version.content,
        bundle: version.bundle ?? undefined,
        commitMessage: version.commitMessage ?? undefined,
        createdBy: version.createdBy || this.ownerId,
      });

      return mapVersion(created);
    });
  }

  // ── Test cases ─────────────────────────────────────────────────────────────

  async listTestCases(promptId: string, split?: TestSplit): Promise<TestCase[]> {
    const condition = split
      ? and(
          eq(testCases.promptId, promptId),
          eq(prompts.ownerId, this.ownerId),
          eq(testCases.split, split)
        )
      : and(eq(testCases.promptId, promptId), eq(prompts.ownerId, this.ownerId));

    const rows = await this.database
      .select({ testCase: testCases })
      .from(testCases)
      .innerJoin(prompts, eq(testCases.promptId, prompts.id))
      .where(condition)
      .orderBy(asc(testCases.createdAt));

    return rows.map((row) => mapTestCase(row.testCase));
  }

  async createTestCase(testCase: NewTestCaseInput): Promise<TestCase> {
    return this.database.transaction(async (tx) => {
      await this.assertPromptOwned(testCase.promptId, tx);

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

  async bulkCreateTestCases(items: NewTestCaseInput[]): Promise<TestCase[]> {
    if (items.length === 0) return [];

    return this.database.transaction(async (tx) => {
      await this.assertPromptsOwned(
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

  async updateTestCaseSplits(updates: { id: string; split: TestSplit }[]): Promise<void> {
    if (updates.length === 0) return;

    const splitById = new Map<string, TestSplit>();
    for (const update of updates) {
      splitById.set(update.id, update.split);
    }
    const uniqueIds = Array.from(splitById.keys());

    await this.database.transaction(async (tx) => {
      const ownedCases = await tx
        .select({ id: testCases.id })
        .from(testCases)
        .innerJoin(prompts, eq(testCases.promptId, prompts.id))
        .where(and(inArray(testCases.id, uniqueIds), eq(prompts.ownerId, this.ownerId)));

      if (ownedCases.length !== uniqueIds.length) {
        throw new Error('Test case not found or access denied');
      }

      const devIds: string[] = [];
      const heldOutIds: string[] = [];
      for (const [id, split] of splitById.entries()) {
        if (split === 'dev') {
          devIds.push(id);
        } else {
          heldOutIds.push(id);
        }
      }

      if (devIds.length > 0) {
        await tx.update(testCases).set({ split: 'dev' }).where(inArray(testCases.id, devIds));
      }
      if (heldOutIds.length > 0) {
        await tx
          .update(testCases)
          .set({ split: 'held_out' })
          .where(inArray(testCases.id, heldOutIds));
      }
    });
  }

  async deleteTestCase(id: string): Promise<void> {
    await this.database.transaction(async (tx) => {
      const [ownedCase] = await tx
        .select({ id: testCases.id })
        .from(testCases)
        .innerJoin(prompts, eq(testCases.promptId, prompts.id))
        .where(and(eq(testCases.id, id), eq(prompts.ownerId, this.ownerId)))
        .limit(1);

      if (!ownedCase) {
        throw new Error('Test case not found or access denied');
      }

      await tx.delete(testCases).where(eq(testCases.id, id));
    });
  }

  // ── Attempts ───────────────────────────────────────────────────────────────

  async listAttempts(versionId: string, testCaseId?: string): Promise<Attempt[]> {
    const condition = testCaseId
      ? and(
          eq(attempts.versionId, versionId),
          eq(attempts.testCaseId, testCaseId),
          eq(prompts.ownerId, this.ownerId)
        )
      : and(eq(attempts.versionId, versionId), eq(prompts.ownerId, this.ownerId));

    const rows = await this.database
      .select({ attempt: attempts })
      .from(attempts)
      .innerJoin(versions, eq(attempts.versionId, versions.id))
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(condition)
      .orderBy(asc(attempts.runNumber), asc(attempts.createdAt));

    return rows.map((row) => mapAttempt(row.attempt));
  }

  async appendEvaluationAttempt(item: NewAttemptInput, lease?: EvaluationLease): Promise<Attempt> {
    const [saved] = await this.writeAttempts([item], true, lease);
    return saved;
  }

  async insertAttempts(items: NewAttemptInput[]): Promise<Attempt[]> {
    return this.writeAttempts(items, false);
  }

  private async writeAttempts(items: NewAttemptInput[], append: boolean, lease?: EvaluationLease): Promise<Attempt[]> {
    if (items.length === 0) return [];

    return this.database.transaction(async (tx) => {
      const uniqueVersionIds = [...new Set(items.map((item) => item.versionId))];
      const ownedVersions = await tx
        .select({ id: versions.id, promptId: versions.promptId })
        .from(versions)
        .innerJoin(prompts, eq(versions.promptId, prompts.id))
        .where(and(inArray(versions.id, uniqueVersionIds), eq(prompts.ownerId, this.ownerId)));

      if (ownedVersions.length !== uniqueVersionIds.length) {
        throw new Error('Prompt not found or access denied');
      }
      if (lease) {
        await this.fenceEvaluationWrite(ownedVersions[0].promptId, lease, tx);
      }

      const uniqueTestCaseIds = [...new Set(items.map((item) => item.testCaseId))];
      const ownedTestCases = await tx
        .select({ id: testCases.id, promptId: testCases.promptId })
        .from(testCases)
        .innerJoin(prompts, eq(testCases.promptId, prompts.id))
        .where(and(inArray(testCases.id, uniqueTestCaseIds), eq(prompts.ownerId, this.ownerId)));

      if (ownedTestCases.length !== uniqueTestCaseIds.length) {
        throw new Error('Test case not found or access denied');
      }

      const versionPromptById = new Map(ownedVersions.map((v) => [v.id, v.promptId]));
      const testCasePromptById = new Map(ownedTestCases.map((tc) => [tc.id, tc.promptId]));
      for (const item of items) {
        if (versionPromptById.get(item.versionId) !== testCasePromptById.get(item.testCaseId)) {
          throw new Error('Test case does not belong to prompt');
        }
      }

      let rows = items;
      if (append) {
        const [item] = items;
        const scope = `eval-attempt:${item.versionId}:${item.testCaseId}`;
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${scope}))`);
        const [latest] = await tx.select({ runNumber: max(attempts.runNumber) })
          .from(attempts)
          .where(and(eq(attempts.versionId, item.versionId), eq(attempts.testCaseId, item.testCaseId)));
        rows = [{ ...item, runNumber: Math.max(item.runNumber, (latest?.runNumber ?? 0) + 1) }];
      }

      const inserted = await tx
        .insert(attempts)
        .values(
          rows.map((item) => ({
            versionId: item.versionId,
            testCaseId: item.testCaseId,
            runNumber: item.runNumber,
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
          }))
        )
        .returning();

      return inserted.map(mapAttempt);
    });
  }

  // ── Human labels ───────────────────────────────────────────────────────────

  async listHumanLabelsForPrompt(
    promptId: string
  ): Promise<(HumanLabel & { attempt: Attempt })[]> {
    const rows = await this.database
      .select({ humanLabel: humanLabels, attempt: attempts })
      .from(humanLabels)
      .innerJoin(attempts, eq(humanLabels.attemptId, attempts.id))
      .innerJoin(versions, eq(attempts.versionId, versions.id))
      .innerJoin(prompts, eq(versions.promptId, prompts.id))
      .where(and(eq(prompts.id, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(humanLabels.createdAt));

    return rows.map((row) => ({
      ...mapHumanLabel(row.humanLabel),
      attempt: mapAttempt(row.attempt),
    }));
  }

  async upsertHumanLabel(attemptId: string, label: HumanLabelValue): Promise<HumanLabel> {
    return this.database.transaction(async (tx) => {
      const [ownedAttempt] = await tx
        .select({ id: attempts.id })
        .from(attempts)
        .innerJoin(versions, eq(attempts.versionId, versions.id))
        .innerJoin(prompts, eq(versions.promptId, prompts.id))
        .where(and(eq(attempts.id, attemptId), eq(prompts.ownerId, this.ownerId)))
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

  // ── Judge checks ───────────────────────────────────────────────────────────

  async listJudgeChecks(promptId: string): Promise<JudgeCheck[]> {
    const rows = await this.database
      .select({ judgeCheck: judgeChecks })
      .from(judgeChecks)
      .innerJoin(prompts, eq(judgeChecks.promptId, prompts.id))
      .where(and(eq(judgeChecks.promptId, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(judgeChecks.createdAt));

    return rows.map((row) => mapJudgeCheck(row.judgeCheck));
  }

  async getLatestJudgeCheck(promptId: string, judgeModel?: string): Promise<JudgeCheck | null> {
    const [row] = await this.database
      .select({ judgeCheck: judgeChecks })
      .from(judgeChecks)
      .innerJoin(prompts, eq(judgeChecks.promptId, prompts.id))
      .where(and(
        eq(judgeChecks.promptId, promptId),
        eq(prompts.ownerId, this.ownerId),
        judgeModel === undefined ? undefined : eq(judgeChecks.judgeModel, judgeModel),
        judgeModel === undefined ? undefined : gt(judgeChecks.sampleSize, 0)
      ))
      .orderBy(desc(judgeChecks.createdAt))
      .limit(1);

    return row ? mapJudgeCheck(row.judgeCheck) : null;
  }

  private async fenceEvaluationWrite(promptId: string, lease: EvaluationLease, tx: Tx): Promise<void> {
    if (lease.promptId !== promptId) throw new Error('Evaluation lease belongs to another prompt.');
    // Lock the parent before the lease, the same order as a prompt deletion.
    await this.assertPromptOwned(promptId, tx, true);
    // Renewing in this transaction locks the lease row until the write commits.
    await lease.renew(tx);
  }

  async insertJudgeCheck(check: NewJudgeCheckInput, lease?: EvaluationLease): Promise<JudgeCheck> {
    return this.database.transaction(async (tx) => {
      if (lease) await this.fenceEvaluationWrite(check.promptId, lease, tx);
      else await this.assertPromptOwned(check.promptId, tx);

      const [created] = await tx
        .insert(judgeChecks)
        .values({
          promptId: check.promptId,
          judgeModel: check.judgeModel,
          sampleSize: check.sampleSize,
          rawAgreement: check.rawAgreement,
          cohensKappa: check.cohensKappa,
          orderSwapFlipRate: check.orderSwapFlipRate,
          repeatFlipRate: check.repeatFlipRate,
          tokensIn: check.tokensIn,
          tokensOut: check.tokensOut,
          durationMs: check.durationMs,
        })
        .returning();

      return mapJudgeCheck(created);
    });
  }

  // ── Compare reports ────────────────────────────────────────────────────────

  async listCompareReports(promptId: string): Promise<CompareReport[]> {
    const rows = await this.database
      .select({ compareReport: compareReports })
      .from(compareReports)
      .innerJoin(prompts, eq(compareReports.promptId, prompts.id))
      .where(and(eq(compareReports.promptId, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(compareReports.createdAt));

    return rows.map((row) => mapCompareReport(row.compareReport));
  }

  async insertCompareReport(report: NewCompareReportInput, lease?: EvaluationLease): Promise<CompareReport> {
    return this.database.transaction(async (tx) => {
      if (lease) await this.fenceEvaluationWrite(report.promptId, lease, tx);
      else await this.assertPromptOwned(report.promptId, tx);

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

  // ── Held-out runs ──────────────────────────────────────────────────────────

  async listHeldOutRuns(promptId: string): Promise<HeldOutRun[]> {
    const rows = await this.database
      .select({ heldOutRun: heldOutRuns })
      .from(heldOutRuns)
      .innerJoin(prompts, eq(heldOutRuns.promptId, prompts.id))
      .where(and(eq(heldOutRuns.promptId, promptId), eq(prompts.ownerId, this.ownerId)))
      .orderBy(desc(heldOutRuns.createdAt));

    return rows.map((row) => mapHeldOutRun(row.heldOutRun));
  }

  async insertHeldOutRun(run: NewHeldOutRunInput, lease?: EvaluationLease): Promise<HeldOutRun> {
    return this.database.transaction(async (tx) => {
      if (lease) await this.fenceEvaluationWrite(run.promptId, lease, tx);
      else await this.assertPromptOwned(run.promptId, tx);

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
}

export function createPostgresStorage(ownerId: string): PostgresStorageAdapter {
  return new PostgresStorageAdapter(ownerId);
}
