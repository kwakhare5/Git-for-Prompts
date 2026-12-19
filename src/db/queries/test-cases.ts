import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import {
  splitTestCases as computeTestCaseSplit,
  type NewTestCaseInput,
  type TestCase,
  type TestSplit,
} from '@gfp/core';
import { db } from '@/db';
import { prompts, testCases } from '@/db/schema';
import { assertPromptOwned, assertPromptsOwned, mapTestCase, type Tx } from './shared';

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
