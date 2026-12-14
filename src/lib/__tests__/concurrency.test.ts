import { describe, it, expect, afterAll } from 'vitest';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { randomUUID } from 'crypto';
import { eq, count, inArray } from 'drizzle-orm';
import type { PromptBundle } from '@gfp/core';
import { db } from '@/db';
import { prompts, versions } from '@/db/schema';
import { createVersionRecord } from '@/db/queries';

const RUN_ID = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_PREFIX = `test_owner_concurrency_${RUN_ID}`;

const createdPromptIds: string[] = [];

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

async function seedPrompt(name: string, ownerId: string) {
  const [prompt] = await db
    .insert(prompts)
    .values({ name: `${name} ${RUN_ID}`, ownerId })
    .returning();
  expect(prompt).toBeDefined();
  createdPromptIds.push(prompt.id);
  return prompt;
}

describe('Real PostgreSQL Concurrency & Advisory Lock Suite', () => {
  afterAll(async () => {
    if (!createdPromptIds.length) return;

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
      const testPrompt = await seedPrompt(`Concurrency Test Prompt ${CONCURRENCY_COUNT}`, ownerId);
      const promptId = testPrompt.id;

      const versionResults = await Promise.all(
        Array.from({ length: CONCURRENCY_COUNT }, (_, i) =>
          createVersionRecord(ownerId, {
            promptId,
            bundle: makeBundle(`Concurrent save content iteration ${i + 1}`),
            commitMessage: `Parallel save #${i + 1}`,
          })
        )
      );

      expect(versionResults).toHaveLength(CONCURRENCY_COUNT);

      const allVersions = await db
        .select()
        .from(versions)
        .where(eq(versions.promptId, promptId));

      expect(allVersions).toHaveLength(CONCURRENCY_COUNT);

      const versionNumbers = allVersions.map((v) => v.versionNumber).sort((a, b) => a - b);
      const expectedNumbers = Array.from({ length: CONCURRENCY_COUNT }, (_, i) => i + 1);
      expect(versionNumbers).toEqual(expectedNumbers);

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
});
