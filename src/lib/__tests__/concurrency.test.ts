import { describe, it, expect, afterAll } from 'vitest';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { randomUUID } from 'crypto';
import { db } from '@/db';
import { prompts, versions } from '@/db/schema';
import { insertNextVersion } from '@/lib/actions/versions';
import { eq, count, inArray } from 'drizzle-orm';

// Unique per run so cleanup (and owner IDs) can never collide with a previous
// crashed run or with another suite running against the same local database.
const RUN_ID = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_PREFIX = `test_owner_concurrency_${RUN_ID}`;

const createdPromptIds: string[] = [];

async function seedPrompt(name: string, ownerId: string) {
  const [prompt] = await db
    .insert(prompts)
    .values({ name: `${name} ${RUN_ID}`, ownerId, isPublic: false })
    .returning();
  expect(prompt).toBeDefined();
  createdPromptIds.push(prompt.id);
  return prompt;
}

describe('Real PostgreSQL Concurrency & Advisory Lock Suite', () => {
  afterAll(async () => {
    if (!createdPromptIds.length) return;

    // Errors are NOT swallowed: a failed cleanup fails the suite. Deleting the
    // prompts cascades to versions; verify nothing survived.
    await db.delete(prompts).where(inArray(prompts.id, createdPromptIds));

    const [remaining] = await db
      .select({ count: count() })
      .from(prompts)
      .where(inArray(prompts.id, createdPromptIds));
    expect(Number(remaining.count)).toBe(0);

    const [remainingVersions] = await db
      .select({ count: count() })
      .from(versions)
      .where(inArray(versions.promptId, createdPromptIds));
    expect(Number(remainingVersions.count)).toBe(0);
  });

  it.each([10, 50, 100])(
    'handles %i concurrent version saves without version collisions or lost writes',
    async (CONCURRENCY_COUNT) => {
      const ownerId = `${OWNER_PREFIX}_${CONCURRENCY_COUNT}`;

      // 1. Create a dedicated test prompt for this concurrency size
      const testPrompt = await seedPrompt(`Concurrency Test Prompt ${CONCURRENCY_COUNT}`, ownerId);
      const promptId = testPrompt.id;

      // 2. Dispatch N concurrent version creation requests
      const versionResults = await Promise.all(
        Array.from({ length: CONCURRENCY_COUNT }, (_, i) =>
          db.transaction((tx) =>
            insertNextVersion(tx, {
              promptId,
              content: `Concurrent save content iteration ${i + 1}`,
              commitMessage: `Parallel save #${i + 1}`,
              createdBy: ownerId,
            })
          )
        )
      );

      expect(versionResults).toHaveLength(CONCURRENCY_COUNT);

      // 3. Verify exactly N version rows exist in database
      const allVersions = await db
        .select()
        .from(versions)
        .where(eq(versions.promptId, promptId));

      expect(allVersions).toHaveLength(CONCURRENCY_COUNT);

      // 4. Assert version numbers are strictly 1..N with zero duplicates and zero gaps
      const versionNumbers = allVersions.map((v) => v.versionNumber).sort((a, b) => a - b);
      const expectedNumbers = Array.from({ length: CONCURRENCY_COUNT }, (_, i) => i + 1);
      expect(versionNumbers).toEqual(expectedNumbers);

      // 5. Verify currentVersionId points to the highest committed version
      const [updatedPrompt] = await db
        .select({ currentVersionId: prompts.currentVersionId })
        .from(prompts)
        .where(eq(prompts.id, promptId));

      expect(updatedPrompt.currentVersionId).toBeDefined();
      const highestVersion = allVersions.find((v) => v.versionNumber === CONCURRENCY_COUNT);
      expect(updatedPrompt.currentVersionId).toBe(highestVersion?.id);
    },
    60_000
  );

  it('rolls back completely if a version transaction fails halfway', async () => {
    const ownerId = `${OWNER_PREFIX}_rollback`;
    const testPrompt = await seedPrompt('Rollback Test Prompt', ownerId);
    const promptId = testPrompt.id;

    // Attempt a transaction that throws an intentional error after insertNextVersion
    await expect(
      db.transaction(async (tx) => {
        await insertNextVersion(tx, {
          promptId,
          content: 'Rollback test content',
          createdBy: ownerId,
        });
        throw new Error('Intentional failure to trigger rollback');
      })
    ).rejects.toThrow('Intentional failure to trigger rollback');

    // Verify zero version rows were committed
    const [versionCount] = await db
      .select({ count: count() })
      .from(versions)
      .where(eq(versions.promptId, promptId));

    expect(Number(versionCount.count)).toBe(0);

    // Verify prompt.currentVersionId remains null
    const [promptRow] = await db
      .select({ currentVersionId: prompts.currentVersionId })
      .from(prompts)
      .where(eq(prompts.id, promptId));

    expect(promptRow.currentVersionId).toBeNull();
  }, 30_000);
});
