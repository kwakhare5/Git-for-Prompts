import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import type { PromptBundle } from '@gfp/core';
import * as authModule from '@/lib/auth';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { deletePrompt } from '@/lib/actions/prompts';
import { createVersion, restoreVersion } from '@/lib/actions/versions';

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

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

describe('Cross-Tenant Authorization / BOLA Security Matrix (Real DB)', () => {
  const USER_A = `user_bola_a_${Date.now()}`;
  const USER_B = `user_bola_b_${Date.now()}`;

  let promptBId: string;
  let versionBId: string;

  beforeAll(async () => {
    const [promptB] = await db
      .insert(schema.prompts)
      .values({
        name: `secure-prompt-b-${Date.now()}`,
        description: 'User B confidential prompt',
        ownerId: USER_B,
      })
      .returning();
    promptBId = promptB.id;

    const [versionB] = await db
      .insert(schema.versions)
      .values({
        promptId: promptBId,
        versionNumber: 1,
        bundle: makeBundle('Confidential User B instructions'),
        createdBy: USER_B,
      })
      .returning();
    versionBId = versionB.id;

    await db
      .update(schema.prompts)
      .set({ currentVersionId: versionBId })
      .where(eq(schema.prompts.id, promptBId));
  });

  afterAll(async () => {
    if (promptBId) {
      await db.delete(schema.versions).where(eq(schema.versions.promptId, promptBId));
      await db.delete(schema.prompts).where(eq(schema.prompts.id, promptBId));
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unauthenticated attempts across all actions', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(null);

    await expect(deletePrompt({ promptId: promptBId })).rejects.toThrow('Unauthorized');
    await expect(createVersion({ promptId: promptBId, bundle: makeBundle('hacked') })).rejects.toThrow(
      'Unauthorized'
    );
    await expect(restoreVersion({ promptId: promptBId, versionId: versionBId })).rejects.toThrow(
      'Unauthorized'
    );
  });

  it('rejects User A attempting to delete User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(deletePrompt({ promptId: promptBId })).rejects.toThrow();
  });

  it('rejects User A attempting to create version for User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(
      createVersion({ promptId: promptBId, bundle: makeBundle('unauthorized content') })
    ).rejects.toThrow();
  });

  it('rejects User A attempting to restore version for User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(restoreVersion({ promptId: promptBId, versionId: versionBId })).rejects.toThrow();
  });
});
