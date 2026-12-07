'use server';

import { revalidatePath } from 'next/cache';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { prompts, testCases } from '@/db/schema';
import { getAuthUserId } from '@/lib/auth';
import { handleActionError } from '@/lib/action-error';
import { createPostgresStorage } from '@/lib/db-storage';
import { checkRateLimit } from '@/lib/rate-limit';
import { createTestCaseSchema, deleteTestCaseSchema } from '@/lib/validations';

const bulkImportTestCasesSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  testCases: z
    .array(
      z.object({
        name: z.string().min(1, 'Test case name is required').max(255),
        inputText: z.string().min(1, 'Input text is required'),
        expectedCriteria: z.string().min(1, 'Expected criteria is required'),
      })
    )
    .min(1, 'At least one test case is required')
    .max(500, 'Cannot import more than 500 test cases at once'),
});

const splitTestCasesSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  seed: z.number().finite().optional(),
  force: z.boolean().optional(),
});

function createRng(seed?: number): () => number {
  if (seed === undefined) {
    return () => Math.random();
  }
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function revalidatePromptTestPaths(promptId: string): void {
  revalidatePath(`/dashboard/prompts/${promptId}`);
  revalidatePath(`/dashboard/prompts/${promptId}/tests`);
}

export async function createTestCase(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { success } = await checkRateLimit(userId);
  if (!success) {
    throw new Error('Rate limit exceeded. Please wait a minute before creating more test cases.');
  }

  try {
    const validated = createTestCaseSchema.parse(input);
    const storage = createPostgresStorage(userId);
    const created = await storage.createTestCase({
      promptId: validated.promptId,
      name: validated.name,
      inputText: validated.inputText,
      expectedCriteria: validated.expectedCriteria,
      split: 'dev',
    });

    revalidatePromptTestPaths(validated.promptId);
    return created;
  } catch (err) {
    handleActionError(err, 'Failed to create test case');
  }
}

export async function bulkImportTestCases(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { success } = await checkRateLimit(`expensive:${userId}`);
  if (!success) {
    throw new Error('Rate limit exceeded. Please wait a minute before importing more test cases.');
  }

  try {
    const validated = bulkImportTestCasesSchema.parse(input);
    const storage = createPostgresStorage(userId);
    const created = await storage.bulkCreateTestCases(
      validated.testCases.map((tc) => ({
        promptId: validated.promptId,
        name: tc.name,
        inputText: tc.inputText,
        expectedCriteria: tc.expectedCriteria,
        split: 'dev',
      }))
    );

    revalidatePromptTestPaths(validated.promptId);
    return created;
  } catch (err) {
    handleActionError(err, 'Failed to import test cases');
  }
}

export async function splitTestCases(input: unknown): Promise<{
  devCount: number;
  heldOutCount: number;
  total: number;
}> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = splitTestCasesSchema.parse(input);

    const result = await db.transaction(async (tx) => {
      const [ownedPrompt] = await tx
        .select({ id: prompts.id })
        .from(prompts)
        .where(and(eq(prompts.id, validated.promptId), eq(prompts.ownerId, userId)))
        .limit(1);

      if (!ownedPrompt) {
        throw new Error('Prompt not found or access denied');
      }

      const lockKey = `split:${validated.promptId}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

      const existing = await tx
        .select({ id: testCases.id, split: testCases.split })
        .from(testCases)
        .where(eq(testCases.promptId, validated.promptId))
        .orderBy(asc(testCases.createdAt), asc(testCases.id));

      if (existing.some((tc) => tc.split === 'held_out') && !validated.force) {
        throw new Error('Test cases have already been split');
      }

      const total = existing.length;
      if (total === 0) {
        return { devCount: 0, heldOutCount: 0, total: 0 };
      }

      const shuffled = [...existing];
      const rand = createRng(validated.seed);
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }

      const devCount = Math.ceil(total / 2);
      const heldOutCount = Math.floor(total / 2);
      const devIds = shuffled.slice(0, devCount).map((tc) => tc.id);
      const heldOutIds = shuffled.slice(devCount).map((tc) => tc.id);

      if (devIds.length > 0) {
        await tx.update(testCases).set({ split: 'dev' }).where(inArray(testCases.id, devIds));
      }
      if (heldOutIds.length > 0) {
        await tx
          .update(testCases)
          .set({ split: 'held_out' })
          .where(inArray(testCases.id, heldOutIds));
      }

      return { devCount, heldOutCount, total };
    });

    revalidatePromptTestPaths(validated.promptId);
    return result;
  } catch (err) {
    handleActionError(err, 'Failed to split test cases');
  }
}

export async function deleteTestCase(input: unknown): Promise<{ success: true }> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = deleteTestCaseSchema.parse(input);

    const promptId = await db.transaction(async (tx) => {
      const [ownedCase] = await tx
        .select({ id: testCases.id, promptId: testCases.promptId })
        .from(testCases)
        .innerJoin(prompts, eq(testCases.promptId, prompts.id))
        .where(and(eq(testCases.id, validated.testCaseId), eq(prompts.ownerId, userId)))
        .limit(1);

      if (!ownedCase) {
        throw new Error('Test case not found or access denied');
      }

      await tx.delete(testCases).where(eq(testCases.id, validated.testCaseId));
      return ownedCase.promptId;
    });

    revalidatePromptTestPaths(promptId);
    return { success: true };
  } catch (err) {
    handleActionError(err, 'Failed to delete test case');
  }
}
