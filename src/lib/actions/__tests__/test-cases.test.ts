import { vi, describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type {
  createTestCase as createTestCaseFn,
  bulkImportTestCases as bulkImportTestCasesFn,
  splitTestCases as splitTestCasesFn,
  deleteTestCase as deleteTestCaseFn,
} from '../test-cases';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { auth } from '@clerk/nextjs/server';

dotenv.config({ path: '.env.local' });

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let createTestCase: typeof createTestCaseFn;
let bulkImportTestCases: typeof bulkImportTestCasesFn;
let splitTestCases: typeof splitTestCasesFn;
let deleteTestCase: typeof deleteTestCaseFn;

describe('Test-Case Server Actions Integration Tests (Real DB)', () => {
  const TEST_USER_ID = `user_tc_actions_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const OTHER_USER_ID = `user_tc_other_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const createdPromptIds: string[] = [];
  let userPromptId: string;
  let otherPromptId: string;

  const setAuthUser = (userId: string | null) => {
    vi.mocked(auth).mockImplementation(async () => ({
      userId,
    }) as unknown as Awaited<ReturnType<typeof auth>>);
  };

  beforeAll(async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const testCasesModule = await import('../test-cases');

    db = dbModule.db;
    schema = schemaModule;
    createTestCase = testCasesModule.createTestCase;
    bulkImportTestCases = testCasesModule.bulkImportTestCases;
    splitTestCases = testCasesModule.splitTestCases;
    deleteTestCase = testCasesModule.deleteTestCase;

    const [ownPrompt] = await db
      .insert(schema.prompts)
      .values({
        name: `tc-actions-own-${Date.now()}`,
        ownerId: TEST_USER_ID,
      })
      .returning();
    userPromptId = ownPrompt.id;
    createdPromptIds.push(userPromptId);

    const [foreignPrompt] = await db
      .insert(schema.prompts)
      .values({
        name: `tc-actions-foreign-${Date.now()}`,
        ownerId: OTHER_USER_ID,
      })
      .returning();
    otherPromptId = foreignPrompt.id;
    createdPromptIds.push(otherPromptId);
  });

  beforeEach(() => {
    setAuthUser(TEST_USER_ID);
  });

  afterAll(async () => {
    if (!db || !schema) return;
    for (const id of createdPromptIds) {
      await db.delete(schema.prompts).where(eq(schema.prompts.id, id));
    }
  });

  describe('Authentication Gate', () => {
    it('rejects unauthenticated callers across all test-case actions', async () => {
      setAuthUser(null);

      await expect(
        createTestCase({
          promptId: userPromptId,
          name: 'Case',
          inputText: 'Input',
          expectedCriteria: 'Criteria',
        })
      ).rejects.toThrow('Unauthorized');

      await expect(
        bulkImportTestCases({
          promptId: userPromptId,
          testCases: [{ name: 'Case', inputText: 'Input', expectedCriteria: 'Criteria' }],
        })
      ).rejects.toThrow('Unauthorized');

      await expect(splitTestCases({ promptId: userPromptId })).rejects.toThrow('Unauthorized');

      await expect(
        deleteTestCase({ testCaseId: '6cf98889-4d6c-4a25-86e6-b4c397fdabcd' })
      ).rejects.toThrow('Unauthorized');
    });
  });

  describe('Validation & BOLA Guards', () => {
    it('rejects invalid Zod inputs', async () => {
      await expect(
        createTestCase({
          promptId: 'not-a-uuid',
          name: 'Case',
          inputText: 'Input',
          expectedCriteria: 'Criteria',
        })
      ).rejects.toThrow('Invalid prompt ID');

      await expect(
        bulkImportTestCases({
          promptId: userPromptId,
          testCases: [],
        })
      ).rejects.toThrow('At least one test case is required');

      await expect(deleteTestCase({ testCaseId: 'bad-id' })).rejects.toThrow(
        'Invalid test case ID'
      );
    });

    it('blocks cross-tenant access to another user prompt or test case', async () => {
      await expect(
        createTestCase({
          promptId: otherPromptId,
          name: 'Hijack',
          inputText: 'Input',
          expectedCriteria: 'Criteria',
        })
      ).rejects.toThrow('Prompt not found or access denied');

      await expect(
        bulkImportTestCases({
          promptId: otherPromptId,
          testCases: [{ name: 'Hijack', inputText: 'Input', expectedCriteria: 'Criteria' }],
        })
      ).rejects.toThrow('Prompt not found or access denied');

      await expect(splitTestCases({ promptId: otherPromptId })).rejects.toThrow(
        'Prompt not found or access denied'
      );

      setAuthUser(OTHER_USER_ID);
      const foreignCase = await createTestCase({
        promptId: otherPromptId,
        name: 'Foreign case',
        inputText: 'Secret input',
        expectedCriteria: 'Secret criteria',
      });

      setAuthUser(TEST_USER_ID);
      await expect(deleteTestCase({ testCaseId: foreignCase.id })).rejects.toThrow(
        'Test case not found or access denied'
      );
    });
  });

  describe('Create, Bulk Import, 50/50 Split, and Delete', () => {
    it('creates and bulk-imports test cases defaulting to dev, splits 50/50 deterministically, and freezes held_out', async () => {
      const single = await createTestCase({
        promptId: userPromptId,
        name: 'Case 1',
        inputText: '2 kg onions',
        expectedCriteria: 'Onions 2 kg',
      });
      expect(single.split).toBe('dev');

      const imported = await bulkImportTestCases({
        promptId: userPromptId,
        testCases: [
          { name: 'Case 2', inputText: '1 litre milk', expectedCriteria: 'Milk 1L' },
          { name: 'Case 3', inputText: '3 apples', expectedCriteria: 'Apples 3' },
          { name: 'Case 4', inputText: '500g rice', expectedCriteria: 'Rice 500g' },
          { name: 'Case 5', inputText: '2 loaves bread', expectedCriteria: 'Bread 2' },
        ],
      });
      expect(imported).toHaveLength(4);
      expect(imported.every((tc) => tc.split === 'dev')).toBe(true);

      const splitResult = await splitTestCases({ promptId: userPromptId, seed: 42 });
      expect(splitResult).toEqual({ devCount: 3, heldOutCount: 2, total: 5 });

      const firstRunRows = await db
        .select()
        .from(schema.testCases)
        .where(eq(schema.testCases.promptId, userPromptId));
      const firstHeldOutIds = firstRunRows
        .filter((tc) => tc.split === 'held_out')
        .map((tc) => tc.id)
        .sort();
      expect(firstHeldOutIds).toHaveLength(2);

      // Re-splitting without force is rejected
      await expect(splitTestCases({ promptId: userPromptId, seed: 42 })).rejects.toThrow(
        'Test cases have already been split'
      );

      // Re-splitting with force and same seed is deterministic
      const forceResult = await splitTestCases({
        promptId: userPromptId,
        seed: 42,
        force: true,
      });
      expect(forceResult).toEqual({ devCount: 3, heldOutCount: 2, total: 5 });

      const secondRunRows = await db
        .select()
        .from(schema.testCases)
        .where(eq(schema.testCases.promptId, userPromptId));
      const secondHeldOutIds = secondRunRows
        .filter((tc) => tc.split === 'held_out')
        .map((tc) => tc.id)
        .sort();
      expect(secondHeldOutIds).toEqual(firstHeldOutIds);

      // New cases added after split default to dev (F5)
      const postSplitCase = await createTestCase({
        promptId: userPromptId,
        name: 'Post-split case',
        inputText: '1 dozen eggs',
        expectedCriteria: 'Eggs 12',
      });
      expect(postSplitCase.split).toBe('dev');

      // Delete owned test case
      const deleted = await deleteTestCase({ testCaseId: postSplitCase.id });
      expect(deleted).toEqual({ success: true });
    });
  });
});
