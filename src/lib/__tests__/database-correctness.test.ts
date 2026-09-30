import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));

dotenv.config({ path: '.env.local' });

import { auth } from '@clerk/nextjs/server';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type { restoreVersion as restoreVersionFn } from '@/lib/actions/versions';
import type { PromptBundle } from '@gfp/core';

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let restoreVersion: typeof restoreVersionFn;

describe('Database Correctness & Invariants (Real DB)', () => {
  const TEST_USER_ID = `user_db_invariants_${Date.now()}`;
  const createdPromptIds: string[] = [];
  const createdVersionIds: string[] = [];

  beforeAll(async () => {
    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const versionsModule = await import('@/lib/actions/versions');

    db = dbModule.db;
    schema = schemaModule;
    restoreVersion = versionsModule.restoreVersion;

    vi.mocked(auth).mockResolvedValue({
      userId: TEST_USER_ID,
    } as ReturnType<typeof auth> extends Promise<infer T> ? T : never);
  });

  afterAll(async () => {
    if (!db || !schema) return;
    for (const id of createdVersionIds) {
      await db.delete(schema.versions).where(eq(schema.versions.id, id));
    }
    for (const id of createdPromptIds) {
      await db.delete(schema.prompts).where(eq(schema.prompts.id, id));
    }
  });

  it('restores a version as a new immutable row and preserves the V2 PromptBundle', async () => {
    const bundle: PromptBundle = {
      systemPrompt: 'You are helpful',
      userTemplate: 'Hello {{name}}',
      modelConfig: {
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        temperature: 0.7,
      },
    };

    const [prompt] = await db
      .insert(schema.prompts)
      .values({ name: `Restore Invariants ${Date.now()}`, ownerId: TEST_USER_ID })
      .returning();
    createdPromptIds.push(prompt.id);

    const [v1] = await db
      .insert(schema.versions)
      .values({
        promptId: prompt.id,
        versionNumber: 1,
        content: 'Hello {{name}}',
        bundle,
        commitMessage: 'v1 save',
        createdBy: TEST_USER_ID,
      })
      .returning();
    createdVersionIds.push(v1.id);

    const [v2] = await db
      .insert(schema.versions)
      .values({
        promptId: prompt.id,
        versionNumber: 2,
        content: 'Different content',
        commitMessage: 'v2 save',
        createdBy: TEST_USER_ID,
      })
      .returning();
    createdVersionIds.push(v2.id);

    await db
      .update(schema.prompts)
      .set({ currentVersionId: v2.id })
      .where(eq(schema.prompts.id, prompt.id));

    const restored = await restoreVersion({ promptId: prompt.id, versionId: v1.id });
    createdVersionIds.push(restored.id);

    expect(restored.versionNumber).toBe(3);
    expect(restored.content).toBe('Hello {{name}}');
    expect(restored.bundle).toEqual(bundle);
    expect(restored.commitMessage).toBe('Restored from v1');
    expect(restored.promptId).toBe(prompt.id);

    const rows = await db
      .select()
      .from(schema.versions)
      .where(eq(schema.versions.promptId, prompt.id));
    expect(rows).toHaveLength(3);

    const originalV1 = rows.find((row) => row.id === v1.id);
    expect(originalV1?.content).toBe('Hello {{name}}');
    expect(originalV1?.bundle).toEqual(bundle);

    const [promptRow] = await db
      .select()
      .from(schema.prompts)
      .where(eq(schema.prompts.id, prompt.id));
    expect(promptRow.currentVersionId).toBe(restored.id);
  }, 30_000);
});
