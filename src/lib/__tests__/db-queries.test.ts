import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import dotenv from 'dotenv';
import { eq, sql } from 'drizzle-orm';
import type { PromptBundle } from '@gfp/core';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type * as queriesModule from '@/db/queries';

dotenv.config({ path: '.env.local' });

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let queries: typeof queriesModule;

function makeBundle(userTemplate: string): PromptBundle {
  return {
    systemPrompt: null,
    userTemplate,
    modelConfig: {
      provider: 'groq',
      model: 'openai/gpt-oss-20b',
      temperature: 0.7,
    },
  };
}

describe('Direct Drizzle Queries Integration Tests (Real DB)', () => {
  const OWNER_A = `user_queries_a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const OWNER_B = `user_queries_b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const createdPromptIds: string[] = [];

  beforeAll(async () => {
    const [dbModule, schemaModule, loadedQueries] = await Promise.all([
      import('@/db'),
      import('@/db/schema'),
      import('@/db/queries'),
    ]);

    db = dbModule.db;
    schema = schemaModule;
    queries = loadedQueries;
  });

  afterAll(async () => {
    if (!db || !schema) return;
    for (const id of createdPromptIds) {
      await db.delete(schema.prompts).where(eq(schema.prompts.id, id));
    }
  });

  it('deletes a prompt while a leased evaluation is trying to save its judge check', async () => {
    const { claimEvaluationLease } = await import('@/lib/eval-lease');
    const prompt = await queries.createPromptRecord(OWNER_A, {
      name: `Concurrent prompt deletion ${Date.now()}`,
      description: null,
    });
    createdPromptIds.push(prompt.id);
    const lease = await claimEvaluationLease(prompt.id);
    if (!lease) throw new Error('Expected an evaluation lease for the new prompt');

    const locked = Promise.withResolvers<number>();
    const proceed = Promise.withResolvers<void>();
    const deletion = db.transaction(async (tx) => {
      await tx
        .select({ id: schema.prompts.id })
        .from(schema.prompts)
        .where(eq(schema.prompts.id, prompt.id))
        .for('update');
      const [{ pid }] = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      locked.resolve(pid);
      await proceed.promise;
      await tx.delete(schema.prompts).where(eq(schema.prompts.id, prompt.id));
    });
    let write: ReturnType<typeof queries.insertJudgeCheck> | undefined;
    try {
      const deletionPid = await Promise.race([
        locked.promise,
        deletion.then(() => {
          throw new Error('Deletion ended before acquiring the prompt lock');
        }),
      ]);
      write = queries.insertJudgeCheck(
        OWNER_A,
        {
          promptId: prompt.id,
          judgeModel: 'test-judge',
          sampleSize: 1,
          rawAgreement: 1,
          cohensKappa: 1,
          orderSwapFlipRate: 0,
          tokensIn: null,
          tokensOut: null,
          durationMs: null,
        },
        lease
      );
      const finished = Promise.allSettled([deletion, write] as const);
      await vi.waitFor(
        async () => {
          const [{ blocked }] = await db.execute<{ blocked: boolean }>(sql`
            select exists (
              select from pg_stat_activity
              where datname = current_database() and ${deletionPid} = any(pg_blocking_pids(pid))
            ) as blocked
          `);
          expect(blocked).toBe(true);
        },
        { timeout: 2_000 }
      );
      proceed.resolve();
      const [deleted, saved] = await finished;
      expect(deleted).toEqual({ status: 'fulfilled', value: undefined });
      expect(saved).toEqual({
        status: 'rejected',
        reason: expect.objectContaining({ message: 'Prompt not found or access denied' }),
      });
      expect(await queries.getPrompt(OWNER_A, prompt.id)).toBeNull();
    } finally {
      proceed.resolve();
      await Promise.allSettled([deletion, write]);
    }
  }, 10_000);

  it('creates, fetches, lists dashboard prompts and enforces multi-tenant isolation', async () => {
    const promptA = await queries.createPromptRecord(OWNER_A, {
      name: `queries-prompt-a-${Date.now()}`,
      description: 'Tenant A prompt',
    });
    createdPromptIds.push(promptA.id);

    expect(promptA.id).toBeDefined();
    expect(typeof promptA.createdAt).toBe('string');
    expect(typeof promptA.updatedAt).toBe('string');
    expect(new Date(promptA.createdAt).toISOString()).toBe(promptA.createdAt);

    expect((await queries.getPrompt(OWNER_A, promptA.id))?.id).toBe(promptA.id);
    expect((await queries.getPromptByName(OWNER_A, promptA.name))?.id).toBe(promptA.id);
    const dashboardA = await queries.listPromptsForDashboard(OWNER_A);
    expect(dashboardA.promptsWithStats.some((p) => p.id === promptA.id)).toBe(true);

    expect(await queries.getPrompt(OWNER_B, promptA.id)).toBeNull();
    expect(await queries.getPromptByName(OWNER_B, promptA.name)).toBeNull();
    const dashboardB = await queries.listPromptsForDashboard(OWNER_B);
    expect(dashboardB.promptsWithStats.some((p) => p.id === promptA.id)).toBe(false);
    await expect(queries.deletePromptRecord(OWNER_B, promptA.id)).rejects.toThrow(
      'Prompt not found or access denied'
    );
  });

  it('inserts immutable sequential versions without races and enforces isolation', async () => {
    const promptA = await queries.createPromptRecord(OWNER_A, {
      name: `queries-versions-${Date.now()}`,
      description: null,
    });
    createdPromptIds.push(promptA.id);

    const [v1, v2] = await Promise.all([
      queries.createVersionRecord(OWNER_A, {
        promptId: promptA.id,
        bundle: makeBundle('Hello {{name}}'),
        commitMessage: 'concurrent 1',
      }),
      queries.createVersionRecord(OWNER_A, {
        promptId: promptA.id,
        bundle: makeBundle('Hi {{user}}'),
        commitMessage: 'concurrent 2',
      }),
    ]);

    const numbers = [v1.versionNumber, v2.versionNumber].sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2]);
    expect(typeof v1.createdAt).toBe('string');

    const latest = await queries.getLatestVersion(OWNER_A, promptA.id);
    expect(latest?.versionNumber).toBe(2);
    expect((await queries.getVersionByNumber(OWNER_A, promptA.id, 1))?.versionNumber).toBe(1);
    expect(await queries.listVersions(OWNER_A, promptA.id)).toHaveLength(2);
    expect(await queries.countVersions(OWNER_A, promptA.id)).toBe(2);

    expect(await queries.getVersion(OWNER_B, v1.id)).toBeNull();
    expect(await queries.getVersionByNumber(OWNER_B, promptA.id, 1)).toBeNull();
    expect(await queries.getLatestVersion(OWNER_B, promptA.id)).toBeNull();
    expect(await queries.listVersions(OWNER_B, promptA.id)).toEqual([]);
    await expect(
      queries.createVersionRecord(OWNER_B, {
        promptId: promptA.id,
        bundle: makeBundle('Hijack'),
        commitMessage: null,
      })
    ).rejects.toThrow('Prompt not found or access denied');
  });

  it('manages test cases, splits, and deletes with BOLA guards', async () => {
    const promptA = await queries.createPromptRecord(OWNER_A, {
      name: `queries-cases-${Date.now()}`,
      description: null,
    });
    createdPromptIds.push(promptA.id);

    const single = await queries.createTestCaseRecord(OWNER_A, {
      promptId: promptA.id,
      name: 'Case 1',
      inputText: '2 kg onions',
      expectedCriteria: 'Contains onions 2 kg',
    });
    expect(single.split).toBe('dev');

    const bulk = await queries.bulkCreateTestCases(OWNER_A, [
      {
        promptId: promptA.id,
        name: 'Case 2',
        inputText: '1 litre milk',
        expectedCriteria: 'Contains milk 1 litre',
      },
      {
        promptId: promptA.id,
        name: 'Case 3',
        inputText: '3 apples',
        expectedCriteria: 'Contains apples 3',
      },
    ]);
    expect(bulk).toHaveLength(2);
    expect(bulk.every((tc) => tc.split === 'dev')).toBe(true);

    await queries.updateTestCaseSplits(OWNER_A, [{ id: bulk[0].id, split: 'held_out' }]);

    expect(await queries.listTestCases(OWNER_A, promptA.id)).toHaveLength(3);
    expect(await queries.countTestCases(OWNER_A, promptA.id)).toBe(3);
    expect(await queries.listTestCases(OWNER_A, promptA.id, 'dev')).toHaveLength(2);
    expect(await queries.listTestCases(OWNER_A, promptA.id, 'held_out')).toHaveLength(1);

    expect(await queries.listTestCases(OWNER_B, promptA.id)).toEqual([]);
    await expect(
      queries.createTestCaseRecord(OWNER_B, {
        promptId: promptA.id,
        name: 'BOLA',
        inputText: 'x',
        expectedCriteria: 'y',
      })
    ).rejects.toThrow('Prompt not found or access denied');
    await expect(
      queries.updateTestCaseSplits(OWNER_B, [{ id: single.id, split: 'held_out' }])
    ).rejects.toThrow('Test case not found or access denied');
    await expect(queries.deleteTestCaseRecord(OWNER_B, single.id)).rejects.toThrow(
      'Test case not found or access denied'
    );

    await queries.deleteTestCaseRecord(OWNER_A, single.id);
    expect(await queries.listTestCases(OWNER_A, promptA.id)).toHaveLength(2);
  });

  it('appends attempts, upserts human labels, and stores judge/compare/held-out records', async () => {
    const promptA = await queries.createPromptRecord(OWNER_A, {
      name: `queries-eval-${Date.now()}`,
      description: null,
    });
    createdPromptIds.push(promptA.id);

    const v1 = await queries.createVersionRecord(OWNER_A, {
      promptId: promptA.id,
      bundle: makeBundle('Prompt v1'),
      commitMessage: 'v1',
    });
    const v2 = await queries.createVersionRecord(OWNER_A, {
      promptId: promptA.id,
      bundle: makeBundle('Prompt v2'),
      commitMessage: 'v2',
    });

    const tc = await queries.createTestCaseRecord(OWNER_A, {
      promptId: promptA.id,
      name: 'Eval case',
      inputText: 'Order milk',
      expectedCriteria: 'JSON with milk',
    });

    const attempt1 = await queries.appendEvaluationAttempt(OWNER_A, {
      versionId: v1.id,
      testCaseId: tc.id,
      runNumber: 1,
      status: 'pass',
      actualOutput: '{"item":"milk"}',
      judgeReason: 'Matches',
      errorMessage: null,
      execModel: 'llama-3.3-70b',
      judgeModel: 'llama-3.3-70b',
      execTokensIn: 10,
      execTokensOut: 5,
      judgeTokensIn: null,
      judgeTokensOut: null,
      execDurationMs: 120,
      judgeDurationMs: null,
    });
    const attempt2 = await queries.appendEvaluationAttempt(OWNER_A, {
      versionId: v1.id,
      testCaseId: tc.id,
      runNumber: 2,
      status: 'error',
      actualOutput: null,
      judgeReason: null,
      errorMessage: 'Judge returned invalid JSON',
      execModel: 'llama-3.3-70b',
      judgeModel: 'llama-3.3-70b',
      execTokensIn: 10,
      execTokensOut: 5,
      judgeTokensIn: 8,
      judgeTokensOut: 2,
      execDurationMs: 110,
      judgeDurationMs: 90,
    });

    expect(attempt1.judgeTokensIn).toBeNull();
    expect(attempt2.status).toBe('error');

    const listedAttempts = await queries.listAttempts(OWNER_A, v1.id, tc.id);
    expect(listedAttempts.map((a) => a.runNumber)).toEqual([1, 2]);
    expect(await queries.listAttempts(OWNER_B, v1.id)).toEqual([]);

    const concurrentAppends = await Promise.all(
      Array.from({ length: 6 }, () =>
        queries.appendEvaluationAttempt(OWNER_A, {
          ...attempt1,
          runNumber: 3,
        })
      )
    );
    expect(concurrentAppends.map((attempt) => attempt.runNumber).sort((a, b) => a - b)).toEqual([
      3, 4, 5, 6, 7, 8,
    ]);
    expect(await queries.listAttempts(OWNER_A, v1.id, tc.id)).toHaveLength(8);

    const firstLabel = await queries.upsertHumanLabel(OWNER_A, attempt1.id, 'pass');
    expect(firstLabel.label).toBe('pass');
    const updatedLabel = await queries.upsertHumanLabel(OWNER_A, attempt1.id, 'fail');
    expect(updatedLabel.id).toBe(firstLabel.id);
    expect(updatedLabel.label).toBe('fail');

    const labelsForPrompt = await queries.listHumanLabelsForPrompt(OWNER_A, promptA.id);
    expect(labelsForPrompt).toHaveLength(1);
    expect(labelsForPrompt[0].label).toBe('fail');
    expect(labelsForPrompt[0].attempt.id).toBe(attempt1.id);

    expect(await queries.listHumanLabelsForPrompt(OWNER_B, promptA.id)).toEqual([]);
    await expect(queries.upsertHumanLabel(OWNER_B, attempt1.id, 'pass')).rejects.toThrow(
      'Attempt not found or access denied'
    );

    const check = await queries.insertJudgeCheck(OWNER_A, {
      promptId: promptA.id,
      judgeModel: 'llama-3.3-70b',
      sampleSize: 40,
      rawAgreement: 0.9,
      cohensKappa: 0.78,
      orderSwapFlipRate: 0.05,
      tokensIn: 1000,
      tokensOut: 200,
      durationMs: 4500,
    });
    expect((await queries.getLatestJudgeCheck(OWNER_A, promptA.id))?.id).toBe(check.id);
    expect(await queries.listJudgeChecks(OWNER_A, promptA.id)).toHaveLength(1);
    expect(await queries.getLatestJudgeCheck(OWNER_B, promptA.id)).toBeNull();
    expect((await queries.getLatestJudgeCheck(OWNER_A, promptA.id, check.judgeModel))?.id).toBe(
      check.id
    );
    expect(await queries.getLatestJudgeCheck(OWNER_A, promptA.id, 'another-judge')).toBeNull();

    const report = await queries.insertCompareReport(OWNER_A, {
      promptId: promptA.id,
      versionAId: v1.id,
      versionBId: v2.id,
      split: 'dev',
      runsPerCase: 5,
      verdict: 'BETTER',
      gapPoints: 12.5,
      ciLow: 3.0,
      ciHigh: 21.0,
      errorRateA: 0.0,
      errorRateB: 0.02,
      totalTokensIn: 500,
      totalTokensOut: 120,
      totalDurationMs: 2200,
      weakJudgeWarning: false,
    });
    expect(await queries.listCompareReports(OWNER_A, promptA.id)).toHaveLength(1);
    expect(report.verdict).toBe('BETTER');
    expect(await queries.listCompareReports(OWNER_B, promptA.id)).toEqual([]);

    const heldOutRun = await queries.insertHeldOutRun(OWNER_A, {
      promptId: promptA.id,
      versionId: v2.id,
      compareReportId: report.id,
    });
    expect(heldOutRun.compareReportId).toBe(report.id);
    expect(await queries.listHeldOutRuns(OWNER_A, promptA.id)).toHaveLength(1);
    expect(await queries.listHeldOutRuns(OWNER_B, promptA.id)).toEqual([]);

    const dashboard = await queries.listPromptsForDashboard(OWNER_A);
    const summary = dashboard.promptsWithStats.find((p) => p.id === promptA.id);
    expect(summary).toBeDefined();
    expect(summary?.versionCount).toBe(2);
    expect(summary?.latestVerdict).toBe('BETTER');
    expect(dashboard.stats.totalAttempts).toBeGreaterThanOrEqual(8);
    expect(dashboard.stats.heldOutRunCount).toBeGreaterThanOrEqual(1);
    expect(dashboard.stats.latestJudgeKappa).toBe(0.78);
  });
});
