import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
import { eq, and } from 'drizzle-orm';
import type { PromptBundle } from '@gfp/core';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type { createPrompt as createPromptFn, deletePrompt as deletePromptFn } from '../prompts';
import type { createVersion as createVersionFn, restoreVersion as restoreVersionFn } from '../versions';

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
let createPrompt: typeof createPromptFn;
let deletePrompt: typeof deletePromptFn;
let createVersion: typeof createVersionFn;
let restoreVersion: typeof restoreVersionFn;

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

describe('Server Actions Integration Tests', () => {
  const TEST_USER_ID = `user_clerk_actions_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const createdPromptIds: string[] = [];
  const createdVersionIds: string[] = [];

  const trackPrompt = (id: string) => createdPromptIds.push(id);
  const trackVersion = (id: string) => createdVersionIds.push(id);

  beforeAll(async () => {
    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const promptsModule = await import('../prompts');
    const versionsModule = await import('../versions');

    db = dbModule.db;
    schema = schemaModule;
    createPrompt = promptsModule.createPrompt;
    deletePrompt = promptsModule.deletePrompt;
    createVersion = versionsModule.createVersion;
    restoreVersion = versionsModule.restoreVersion;

    vi.mocked(auth).mockImplementation(async () => ({
      userId: TEST_USER_ID,
    } as unknown as Awaited<ReturnType<typeof auth>>));
  });

  afterAll(async () => {
    if (db && schema) {
      for (const id of createdVersionIds) {
        await db.delete(schema.versions).where(eq(schema.versions.id, id));
      }
      for (const id of createdPromptIds) {
        await db.delete(schema.prompts).where(eq(schema.prompts.id, id));
      }
    }
  });

  describe('Authentication Gate', () => {
    it('rejects unauthenticated users with Unauthorized exception', async () => {
      vi.mocked(auth).mockImplementationOnce(async () => ({
        userId: null,
      } as unknown as Awaited<ReturnType<typeof auth>>));

      await expect(createPrompt({ name: 'Blocked prompt' })).rejects.toThrow('Unauthorized');
    });
  });

  describe('Prompt Actions', () => {
    it('successfully creates a prompt and saves to database', async () => {
      const validPrompt = {
        name: `Developer Prompt ${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        description: 'Used for coding code review prompts',
      };

      const result = await createPrompt(validPrompt);
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(validPrompt.name);
      trackPrompt(result.id);

      const [row] = await db
        .select()
        .from(schema.prompts)
        .where(eq(schema.prompts.id, result.id));
      expect(row?.ownerId).toBe(TEST_USER_ID);
    });

    it('rejects malformed inputs based on Zod validations', async () => {
      const invalidPrompt = { name: '' };
      await expect(createPrompt(invalidPrompt)).rejects.toThrow('Name is required');
    });

    it('deletes prompts owned by the active user', async () => {
      const [promptToDelete] = await db
        .insert(schema.prompts)
        .values({
          name: `Garbage Prompt ${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          description: 'Will be deleted',
          ownerId: TEST_USER_ID,
        })
        .returning();
      trackPrompt(promptToDelete.id);

      const response = await deletePrompt({ promptId: promptToDelete.id });
      expect(response.success).toBe(true);

      const [deletedCheck] = await db
        .select()
        .from(schema.prompts)
        .where(eq(schema.prompts.id, promptToDelete.id));
      expect(deletedCheck).toBeUndefined();
    });
  });

  describe('Version Actions', () => {
    let activePromptId: string;

    beforeAll(async () => {
      const [prompt] = await db
        .insert(schema.prompts)
        .values({
          name: `Version Sandbox Prompt ${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          description: 'Testing incrementing and restoring versions',
          ownerId: TEST_USER_ID,
        })
        .returning();
      activePromptId = prompt.id;
      trackPrompt(activePromptId);
    });

    it('creates version 1, auto-increments version number, and updates prompt parent link', async () => {
      const bundle = makeBundle('System: You are v1.');
      const v1Result = await createVersion({
        promptId: activePromptId,
        bundle,
        commitMessage: 'First save',
      });

      expect(v1Result.id).toBeDefined();
      expect(v1Result.versionNumber).toBe(1);
      expect(v1Result.bundle).toEqual(bundle);
      trackVersion(v1Result.id);

      const [parentPrompt] = await db
        .select()
        .from(schema.prompts)
        .where(eq(schema.prompts.id, activePromptId));
      expect(parentPrompt.currentVersionId).toBe(v1Result.id);
    });

    it('creates version 2 and increments version number correctly', async () => {
      const bundle = makeBundle('System: You are v2.');
      const v2Result = await createVersion({
        promptId: activePromptId,
        bundle,
        commitMessage: 'Second save',
      });

      expect(v2Result.versionNumber).toBe(2);
      expect(v2Result.bundle).toEqual(bundle);
      trackVersion(v2Result.id);

      const [parentPrompt] = await db
        .select()
        .from(schema.prompts)
        .where(eq(schema.prompts.id, activePromptId));
      expect(parentPrompt.currentVersionId).toBe(v2Result.id);
    });

    it('restores v1 by inserting it as v3 with historical bundle', async () => {
      const [v1Record] = await db
        .select()
        .from(schema.versions)
        .where(and(eq(schema.versions.promptId, activePromptId), eq(schema.versions.versionNumber, 1)));

      const restored = await restoreVersion({
        promptId: activePromptId,
        versionId: v1Record.id,
      });

      expect(restored.versionNumber).toBe(3);
      expect(restored.bundle).toEqual(makeBundle('System: You are v1.'));
      expect(restored.commitMessage).toBe('Restored from v1');
      trackVersion(restored.id);

      const [parentPrompt] = await db
        .select()
        .from(schema.prompts)
        .where(eq(schema.prompts.id, activePromptId));
      expect(parentPrompt.currentVersionId).toBe(restored.id);

      const rows = await db
        .select()
        .from(schema.versions)
        .where(eq(schema.versions.promptId, activePromptId));
      expect(rows).toHaveLength(3);
      expect(rows.find((row) => row.id === v1Record.id)?.bundle).toEqual(
        makeBundle('System: You are v1.')
      );
    });

    it('rejects version restoration if the version ID belongs to a different prompt', async () => {
      const [otherPrompt] = await db
        .insert(schema.prompts)
        .values({
          name: `Foreign Version Prompt ${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          ownerId: TEST_USER_ID,
        })
        .returning();
      trackPrompt(otherPrompt.id);

      const [otherVersion] = await db
        .insert(schema.versions)
        .values({
          promptId: otherPrompt.id,
          versionNumber: 1,
          bundle: makeBundle('Secret text'),
          createdBy: TEST_USER_ID,
        })
        .returning();
      trackVersion(otherVersion.id);

      await expect(
        restoreVersion({
          promptId: activePromptId,
          versionId: otherVersion.id,
        })
      ).rejects.toThrow('Version does not belong to this prompt');
    });
  });
});
