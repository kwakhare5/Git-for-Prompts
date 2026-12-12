import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type { createPostgresStorage as createPostgresStorageFn } from '@/lib/db-storage';

dotenv.config({ path: '.env.local' });

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let createPostgresStorage: typeof createPostgresStorageFn;

describe('PostgresStorageAdapter Integration Tests (Real DB)', () => {
  const OWNER_A = `user_storage_a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const OWNER_B = `user_storage_b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const createdPromptIds: string[] = [];

  beforeAll(async () => {
    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const storageModule = await import('@/lib/db-storage');

    db = dbModule.db;
    schema = schemaModule;
    createPostgresStorage = storageModule.createPostgresStorage;
  });

  afterAll(async () => {
    if (!db || !schema) return;
    for (const id of createdPromptIds) {
      await db.delete(schema.prompts).where(eq(schema.prompts.id, id));
    }
  });

  it('creates, fetches, lists prompts and enforces multi-tenant isolation', async () => {
    const storageA = createPostgresStorage(OWNER_A);
    const storageB = createPostgresStorage(OWNER_B);

    const promptA = await storageA.createPrompt({
      name: `storage-prompt-a-${Date.now()}`,
      description: 'Tenant A prompt',
      currentVersionId: null,
    });
    createdPromptIds.push(promptA.id);

    expect(promptA.id).toBeDefined();
    expect(typeof promptA.createdAt).toBe('string');
    expect(typeof promptA.updatedAt).toBe('string');
    expect(new Date(promptA.createdAt).toISOString()).toBe(promptA.createdAt);

    expect((await storageA.getPrompt(promptA.id))?.id).toBe(promptA.id);
    expect((await storageA.getPromptByName(promptA.name))?.id).toBe(promptA.id);
    expect((await storageA.listPrompts()).some((p) => p.id === promptA.id)).toBe(true);

    // Tenant B cannot see Tenant A's prompt
    expect(await storageB.getPrompt(promptA.id)).toBeNull();
    expect(await storageB.getPromptByName(promptA.name)).toBeNull();
    expect((await storageB.listPrompts()).some((p) => p.id === promptA.id)).toBe(false);
  });

  it('inserts immutable sequential versions without races and enforces isolation', async () => {
    const storageA = createPostgresStorage(OWNER_A);
    const storageB = createPostgresStorage(OWNER_B);

    const promptA = await storageA.createPrompt({
      name: `storage-versions-${Date.now()}`,
      description: null,
      currentVersionId: null,
    });
    createdPromptIds.push(promptA.id);

    const [v1, v2] = await Promise.all([
      storageA.insertVersion({
        promptId: promptA.id,
        versionNumber: 1,
        content: 'Hello {{name}}',
        bundle: null,
        commitMessage: 'concurrent 1',
        variables: ['name'],
        createdBy: OWNER_A,
      }),
      storageA.insertVersion({
        promptId: promptA.id,
        versionNumber: 2,
        content: 'Hi {{user}}',
        bundle: null,
        commitMessage: 'concurrent 2',
        variables: ['user'],
        createdBy: OWNER_A,
      }),
    ]);

    const numbers = [v1.versionNumber, v2.versionNumber].sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2]);
    expect(typeof v1.createdAt).toBe('string');

    const latest = await storageA.getLatestVersion(promptA.id);
    expect(latest?.versionNumber).toBe(2);
    expect((await storageA.getVersionByNumber(promptA.id, 1))?.versionNumber).toBe(1);
    expect(await storageA.listVersions(promptA.id)).toHaveLength(2);

    // Tenant B isolation
    expect(await storageB.getVersion(v1.id)).toBeNull();
    expect(await storageB.getVersionByNumber(promptA.id, 1)).toBeNull();
    expect(await storageB.getLatestVersion(promptA.id)).toBeNull();
    expect(await storageB.listVersions(promptA.id)).toEqual([]);
    await expect(
      storageB.insertVersion({
        promptId: promptA.id,
        versionNumber: 3,
        content: 'Hijack',
        bundle: null,
        commitMessage: null,
        variables: [],
        createdBy: OWNER_B,
      })
    ).rejects.toThrow('Prompt not found or access denied');
  });

  it('manages test cases, splits, and deletes with BOLA guards', async () => {
    const storageA = createPostgresStorage(OWNER_A);
    const storageB = createPostgresStorage(OWNER_B);

    const promptA = await storageA.createPrompt({
      name: `storage-cases-${Date.now()}`,
      description: null,
      currentVersionId: null,
    });
    createdPromptIds.push(promptA.id);

    const single = await storageA.createTestCase({
      promptId: promptA.id,
      name: 'Case 1',
      inputText: '2 kg onions',
      expectedCriteria: 'Contains onions 2 kg',
    });
    expect(single.split).toBe('dev');

    const bulk = await storageA.bulkCreateTestCases([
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

    await storageA.updateTestCaseSplits([{ id: bulk[0].id, split: 'held_out' }]);

    expect(await storageA.listTestCases(promptA.id)).toHaveLength(3);
    expect(await storageA.listTestCases(promptA.id, 'dev')).toHaveLength(2);
    expect(await storageA.listTestCases(promptA.id, 'held_out')).toHaveLength(1);

    // Tenant B cannot read or mutate Tenant A's test cases
    expect(await storageB.listTestCases(promptA.id)).toEqual([]);
    await expect(
      storageB.createTestCase({
        promptId: promptA.id,
        name: 'BOLA',
        inputText: 'x',
        expectedCriteria: 'y',
      })
    ).rejects.toThrow('Prompt not found or access denied');
    await expect(
      storageB.updateTestCaseSplits([{ id: single.id, split: 'held_out' }])
    ).rejects.toThrow('Test case not found or access denied');
    await expect(storageB.deleteTestCase(single.id)).rejects.toThrow(
      'Test case not found or access denied'
    );

    await storageA.deleteTestCase(single.id);
    expect(await storageA.listTestCases(promptA.id)).toHaveLength(2);
  });

  it('appends attempts, upserts human labels, and stores judge/compare/held-out records', async () => {
    const storageA = createPostgresStorage(OWNER_A);
    const storageB = createPostgresStorage(OWNER_B);

    const promptA = await storageA.createPrompt({
      name: `storage-eval-${Date.now()}`,
      description: null,
      currentVersionId: null,
    });
    createdPromptIds.push(promptA.id);

    const v1 = await storageA.insertVersion({
      promptId: promptA.id,
      versionNumber: 1,
      content: 'Prompt v1',
      bundle: null,
      commitMessage: 'v1',
      variables: [],
      createdBy: OWNER_A,
    });
    const v2 = await storageA.insertVersion({
      promptId: promptA.id,
      versionNumber: 2,
      content: 'Prompt v2',
      bundle: null,
      commitMessage: 'v2',
      variables: [],
      createdBy: OWNER_A,
    });

    const tc = await storageA.createTestCase({
      promptId: promptA.id,
      name: 'Eval case',
      inputText: 'Order milk',
      expectedCriteria: 'JSON with milk',
    });

    const insertedAttempts = await storageA.insertAttempts([
      {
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
      },
      {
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
      },
    ]);

    expect(insertedAttempts).toHaveLength(2);
    expect(insertedAttempts[0].judgeTokensIn).toBeNull();
    expect(insertedAttempts[1].status).toBe('error');

    const listedAttempts = await storageA.listAttempts(v1.id, tc.id);
    expect(listedAttempts.map((a) => a.runNumber)).toEqual([1, 2]);
    expect(await storageB.listAttempts(v1.id)).toEqual([]);

    const concurrentAppends = await Promise.all(Array.from({ length: 6 }, () =>
      storageA.appendEvaluationAttempt({ ...insertedAttempts[0], runNumber: 3 })
    ));
    expect(concurrentAppends.map((attempt) => attempt.runNumber).sort((a, b) => a - b))
      .toEqual([3, 4, 5, 6, 7, 8]);
    expect(await storageA.listAttempts(v1.id, tc.id)).toHaveLength(8);

    // Upsert human label (insert then update in place)
    const firstLabel = await storageA.upsertHumanLabel(insertedAttempts[0].id, 'pass');
    expect(firstLabel.label).toBe('pass');
    const updatedLabel = await storageA.upsertHumanLabel(insertedAttempts[0].id, 'fail');
    expect(updatedLabel.id).toBe(firstLabel.id);
    expect(updatedLabel.label).toBe('fail');

    const labelsForPrompt = await storageA.listHumanLabelsForPrompt(promptA.id);
    expect(labelsForPrompt).toHaveLength(1);
    expect(labelsForPrompt[0].label).toBe('fail');
    expect(labelsForPrompt[0].attempt.id).toBe(insertedAttempts[0].id);

    expect(await storageB.listHumanLabelsForPrompt(promptA.id)).toEqual([]);
    await expect(storageB.upsertHumanLabel(insertedAttempts[0].id, 'pass')).rejects.toThrow(
      'Attempt not found or access denied'
    );

    // Judge check
    const check = await storageA.insertJudgeCheck({
      promptId: promptA.id,
      judgeModel: 'llama-3.3-70b',
      sampleSize: 40,
      rawAgreement: 0.9,
      cohensKappa: 0.78,
      orderSwapFlipRate: 0.05,
      repeatFlipRate: 0.025,
      tokensIn: 1000,
      tokensOut: 200,
      durationMs: 4500,
    });
    expect((await storageA.getLatestJudgeCheck(promptA.id))?.id).toBe(check.id);
    expect(await storageA.listJudgeChecks(promptA.id)).toHaveLength(1);
    expect(await storageB.getLatestJudgeCheck(promptA.id)).toBeNull();
    expect((await storageA.getLatestJudgeCheck(promptA.id, check.judgeModel))?.id).toBe(check.id);
    expect(await storageA.getLatestJudgeCheck(promptA.id, 'another-judge')).toBeNull();

    // Compare report (including self-comparison compatibility)
    const report = await storageA.insertCompareReport({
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
    expect(await storageA.listCompareReports(promptA.id)).toHaveLength(1);
    expect(report.verdict).toBe('BETTER');
    expect(await storageB.listCompareReports(promptA.id)).toEqual([]);

    // Held-out run
    const heldOutRun = await storageA.insertHeldOutRun({
      promptId: promptA.id,
      versionId: v2.id,
      compareReportId: report.id,
    });
    expect(heldOutRun.compareReportId).toBe(report.id);
    expect(await storageA.listHeldOutRuns(promptA.id)).toHaveLength(1);
    expect(await storageB.listHeldOutRuns(promptA.id)).toEqual([]);
  });
});
