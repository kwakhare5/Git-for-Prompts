/**
 * Integration tests for test runner server actions.
 *
 * Requires a running Postgres database (DATABASE_URL in .env.local).
 * AI calls are mocked so no Groq/OpenRouter credentials needed.
 *
 * Covers: createTestCase, deleteTestCase, runTestsForVersion,
 *         runComparisonForVersions (auth guards + happy paths).
 */

import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
import { randomUUID } from 'crypto';
import { eq, and, count, inArray } from 'drizzle-orm';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type {
  createTestCase as createTestCaseFn,
  deleteTestCase as deleteTestCaseFn,
  runTestsForVersion as runTestsForVersionFn,
  runComparisonForVersions as runComparisonForVersionsFn,
} from '../tests';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// Mock only external billable 3rd-party LLM APIs via fetch (allowed by AGENTS.md)
const originalFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = vi.fn().mockImplementation(async (input: string | URL | Request) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('api.groq.com') || urlStr.includes('openrouter.ai') || urlStr.includes('openai.com')) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '{"passed": true, "reason": "Evaluated successfully"}',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return originalFetch(input);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

import { auth } from '@clerk/nextjs/server';

dotenv.config({ path: '.env.local' });

// ─── Test state ───────────────────────────────────────────────────────────────

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let createTestCase: typeof createTestCaseFn;
let deleteTestCase: typeof deleteTestCaseFn;
let runTestsForVersion: typeof runTestsForVersionFn;
let runComparisonForVersions: typeof runComparisonForVersionsFn;

describe('Test Runner Server Actions', () => {
  // Unique per run so a crashed previous run can never collide with this one
  // (prompt names are unique per owner, owner IDs are unique per run).
  const RUN_ID = `${Date.now()}_${randomUUID().slice(0, 8)}`;
  const TEST_USER_ID = `user_clerk_test_runner_${RUN_ID}`;
  const OTHER_USER_ID = `user_clerk_test_runner_other_${RUN_ID}`;

  // IDs tracked for assertions within the run (cleanup is scoped by owner IDs).
  const promptIds: string[] = [];
  const versionIds: string[] = [];
  const testCaseIds: string[] = [];

  // ─── Setup ───────────────────────────────────────────────────────────
  beforeAll(async () => {
    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const testsModule = await import('../tests');

    db = dbModule.db;
    schema = schemaModule;
    createTestCase = testsModule.createTestCase;
    deleteTestCase = testsModule.deleteTestCase;
    runTestsForVersion = testsModule.runTestsForVersion;
    runComparisonForVersions = testsModule.runComparisonForVersions;

    vi.mocked(auth).mockResolvedValue({ userId: TEST_USER_ID } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);

    // Seed: prompt owned by TEST_USER_ID
    const [prompt] = await db
      .insert(schema.prompts)
      .values({ name: 'Test Prompt', ownerId: TEST_USER_ID })
      .returning();
    promptIds.push(prompt.id);

    // Seed: two versions of that prompt
    const [v1] = await db
      .insert(schema.versions)
      .values({ promptId: prompt.id, versionNumber: 1, content: 'v1 content', createdBy: TEST_USER_ID })
      .returning();
    const [v2] = await db
      .insert(schema.versions)
      .values({ promptId: prompt.id, versionNumber: 2, content: 'v2 content', createdBy: TEST_USER_ID })
      .returning();
    versionIds.push(v1.id, v2.id);

    // Seed: prompt owned by OTHER_USER_ID
    const [otherPrompt] = await db
      .insert(schema.prompts)
      .values({ name: 'Other Prompt', ownerId: OTHER_USER_ID })
      .returning();
    promptIds.push(otherPrompt.id);
  });

  afterAll(async () => {
    if (!db) return;

    // Cleanup is scoped to this run's unique owner IDs, so it removes exactly
    // the rows this test created and can never touch another run's data.
    // Errors are NOT swallowed: a failed cleanup must fail the suite loudly.
    await db
      .delete(schema.prompts)
      .where(inArray(schema.prompts.ownerId, [TEST_USER_ID, OTHER_USER_ID]));

    // Verify the cascade actually removed every dependent row.
    const [remainingPrompts] = await db
      .select({ count: count() })
      .from(schema.prompts)
      .where(inArray(schema.prompts.ownerId, [TEST_USER_ID, OTHER_USER_ID]));
    expect(Number(remainingPrompts.count)).toBe(0);

    if (promptIds.length) {
      const [remainingCases] = await db
        .select({ count: count() })
        .from(schema.testCases)
        .where(inArray(schema.testCases.promptId, promptIds));
      expect(Number(remainingCases.count)).toBe(0);
    }

    if (versionIds.length) {
      const [remainingVersions] = await db
        .select({ count: count() })
        .from(schema.versions)
        .where(inArray(schema.versions.id, versionIds));
      expect(Number(remainingVersions.count)).toBe(0);

      const [remainingResults] = await db
        .select({ count: count() })
        .from(schema.testResults)
        .where(inArray(schema.testResults.versionId, versionIds));
      expect(Number(remainingResults.count)).toBe(0);
    }
  });

  // ─── createTestCase ───────────────────────────────────────────────────

  describe('createTestCase', () => {
    it('creates a test case for an owned prompt', async () => {
      const result = await createTestCase({
        promptId: promptIds[0],
        name: 'Check output length',
        inputText: 'Hello, world',
        expectedCriteria: 'Response must be under 50 words',
      });

      expect(result).toMatchObject({
        promptId: promptIds[0],
        name: 'Check output length',
        inputText: 'Hello, world',
      });

      testCaseIds.push(result.id);
    });

    it('rejects when not authenticated', async () => {
      vi.mocked(auth).mockResolvedValueOnce({ userId: null } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
      await expect(
        createTestCase({ promptId: promptIds[0], name: 'x', inputText: 'y', expectedCriteria: 'z' })
      ).rejects.toThrow('Unauthorized');
    });

    it('rejects when prompt is owned by another user', async () => {
      await expect(
        createTestCase({
          promptId: promptIds[1], // OTHER_USER prompt
          name: 'Sneaky case',
          inputText: 'x',
          expectedCriteria: 'y',
        })
      ).rejects.toThrow('Prompt not found or access denied');
    });

    it('rejects invalid input (missing fields)', async () => {
      await expect(createTestCase({})).rejects.toThrow();
    });
  });

  // ─── deleteTestCase ───────────────────────────────────────────────────

  describe('deleteTestCase', () => {
    it('deletes a test case owned by the user', async () => {
      // Create a temp test case to delete
      const [tc] = await db
        .insert(schema.testCases)
        .values({
          promptId: promptIds[0],
          name: 'To be deleted',
          inputText: 'x',
          expectedCriteria: 'y',
        })
        .returning();

      const result = await deleteTestCase({ testCaseId: tc.id });
      expect(result).toEqual({ success: true });

      const [found] = await db
        .select()
        .from(schema.testCases)
        .where(eq(schema.testCases.id, tc.id));
      expect(found).toBeUndefined();
    });

    it('rejects when not authenticated', async () => {
      vi.mocked(auth).mockResolvedValueOnce({ userId: null } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
      await expect(deleteTestCase({ testCaseId: 'any-id' })).rejects.toThrow('Unauthorized');
    });

    it('rejects deletion of another user\'s test case', async () => {
      // Temporarily switch to other user, try to delete test case owned by TEST_USER_ID
      vi.mocked(auth).mockResolvedValueOnce({ userId: OTHER_USER_ID } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
      await expect(
        deleteTestCase({ testCaseId: testCaseIds[0] })
      ).rejects.toThrow('Access denied');
    });
  });

  // ─── runTestsForVersion ───────────────────────────────────────────────

  describe('runTestsForVersion', () => {
    it('returns empty array when no test cases exist', async () => {
      // Use a fresh prompt+version that has NO test cases — isolated from the shared prompt
      const [freshPrompt] = await db
        .insert(schema.prompts)
        .values({ name: 'Empty Prompt', ownerId: TEST_USER_ID })
        .returning();
      promptIds.push(freshPrompt.id);

      const [freshVersion] = await db
        .insert(schema.versions)
        .values({ promptId: freshPrompt.id, versionNumber: 1, content: 'no tests', createdBy: TEST_USER_ID })
        .returning();
      versionIds.push(freshVersion.id);

      const result = await runTestsForVersion({ versionId: freshVersion.id });
      expect(result).toEqual([]);
    });

    it('runs tests and persists results', async () => {
      // Fresh isolated prompt + version — completely clean, no prior test cases
      const [runPrompt] = await db
        .insert(schema.prompts)
        .values({ name: 'Run Test Prompt', ownerId: TEST_USER_ID })
        .returning();
      promptIds.push(runPrompt.id);

      const [runVersion] = await db
        .insert(schema.versions)
        .values({ promptId: runPrompt.id, versionNumber: 1, content: 'v1 run content', createdBy: TEST_USER_ID })
        .returning();
      versionIds.push(runVersion.id);

      // Create exactly one test case for this prompt
      const [tc] = await db
        .insert(schema.testCases)
        .values({
          promptId: runPrompt.id,
          name: 'Mock test case',
          inputText: 'Test input',
          expectedCriteria: 'Test must pass',
        })
        .returning();
      testCaseIds.push(tc.id);

      const results = await runTestsForVersion({ versionId: runVersion.id });

      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        testCaseId: tc.id,
        passed: true,
        actualOutput: expect.any(String),
        persisted: true,
      });

      // Verify it was written to DB
      const [saved] = await db
        .select()
        .from(schema.testResults)
        .where(
          and(
            eq(schema.testResults.versionId, runVersion.id),
            eq(schema.testResults.testCaseId, tc.id)
          )
        );
      expect(saved).toBeDefined();
      expect(saved.passed).toBe(true);
    });

    it('upserts on re-run (no duplicate rows)', async () => {
      // Run again — should update existing row, not insert new one
      await runTestsForVersion({ versionId: versionIds[0] });

      const rows = await db
        .select()
        .from(schema.testResults)
        .where(eq(schema.testResults.versionId, versionIds[0]));

      // Should still be exactly one row per test case (upsert, not append)
      const uniqueTestCaseIds = new Set(rows.map((r) => r.testCaseId));
      expect(rows.length).toBe(uniqueTestCaseIds.size);
    });

    it('rejects when version is not owned by user', async () => {
      vi.mocked(auth).mockResolvedValueOnce({ userId: OTHER_USER_ID } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
      await expect(
        runTestsForVersion({ versionId: versionIds[0] })
      ).rejects.toThrow('Access denied');
    });

    it('rejects when rate limited', async () => {
      const rateLimitModule = await import('@/lib/rate-limit');
      const spy = vi.spyOn(rateLimitModule, 'checkRateLimit').mockResolvedValueOnce({ success: false, remaining: 0, limit: 60, reset: 60 });
      await expect(
        runTestsForVersion({ versionId: versionIds[0] })
      ).rejects.toThrow('Rate limit exceeded');
      spy.mockRestore();
    });
  });

  // ─── runComparisonForVersions ─────────────────────────────────────────

  describe('runComparisonForVersions', () => {
    it('returns empty arrays when no test cases exist for new versions', async () => {
      // Seed a new prompt with two versions and no test cases
      const [p] = await db
        .insert(schema.prompts)
        .values({ name: 'Empty Compare Prompt', ownerId: TEST_USER_ID })
        .returning();
      promptIds.push(p.id);

      const [va] = await db
        .insert(schema.versions)
        .values({ promptId: p.id, versionNumber: 1, content: 'va', createdBy: TEST_USER_ID })
        .returning();
      const [vb] = await db
        .insert(schema.versions)
        .values({ promptId: p.id, versionNumber: 2, content: 'vb', createdBy: TEST_USER_ID })
        .returning();
      versionIds.push(va.id, vb.id);

      const result = await runComparisonForVersions({ versionIdA: va.id, versionIdB: vb.id });
      expect(result.testCases).toEqual([]);
      expect(result.resultsA).toEqual([]);
      expect(result.resultsB).toEqual([]);
    });

    it('runs comparison and returns both sides', async () => {
      const result = await runComparisonForVersions({
        versionIdA: versionIds[0],
        versionIdB: versionIds[1],
      });

      // Both sides should have one result (for the test case created in runTestsForVersion tests)
      expect(result.resultsA).toHaveLength(result.testCases.length);
      expect(result.resultsB).toHaveLength(result.testCases.length);
      expect(result.resultsA[0].passed).toBe(true);
      expect(result.resultsB[0].passed).toBe(true);
    });

    it('rejects when versions belong to different prompts', async () => {
      const [otherV] = await db
        .insert(schema.versions)
        .values({ promptId: promptIds[1], versionNumber: 1, content: 'other', createdBy: OTHER_USER_ID })
        .returning();
      versionIds.push(otherV.id);

      await expect(
        runComparisonForVersions({ versionIdA: versionIds[0], versionIdB: otherV.id })
      ).rejects.toThrow('same prompt');
    });

    it('rejects access to another user\'s versions', async () => {
      vi.mocked(auth).mockResolvedValueOnce({ userId: OTHER_USER_ID } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
      await expect(
        runComparisonForVersions({ versionIdA: versionIds[0], versionIdB: versionIds[1] })
      ).rejects.toThrow('Access denied');
    });
  });
});
