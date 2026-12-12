import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import * as authModule from '@/lib/auth';
import { db } from '@/db';
import * as schema from '@/db/schema';
import { eq } from 'drizzle-orm';
import { deletePrompt } from '@/lib/actions/prompts';
import { createVersion, restoreVersion } from '@/lib/actions/versions';

// Only mock next/cache to prevent context errors during tests
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

describe('Cross-Tenant Authorization / BOLA Security Matrix (Real DB)', () => {
  const USER_A = `user_bola_a_${Date.now()}`;
  const USER_B = `user_bola_b_${Date.now()}`;

  let promptBId: string;
  let versionBId: string;

  beforeAll(async () => {
    // 1. Seed User B real assets in PostgreSQL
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
        content: 'Confidential User B instructions',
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
    // Clean up all seeded test data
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
    await expect(createVersion({ promptId: promptBId, content: 'hacked' })).rejects.toThrow('Unauthorized');
    await expect(restoreVersion({ promptId: promptBId, versionId: versionBId })).rejects.toThrow('Unauthorized');
  });

  it('rejects User A attempting to delete User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(deletePrompt({ promptId: promptBId })).rejects.toThrow();
  });

  it('rejects User A attempting to create version for User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(createVersion({ promptId: promptBId, content: 'unauthorized content' })).rejects.toThrow();
  });

  it('rejects User A attempting to restore version for User B prompt', async () => {
    vi.spyOn(authModule, 'getAuthUserId').mockResolvedValue(USER_A);
    await expect(restoreVersion({ promptId: promptBId, versionId: versionBId })).rejects.toThrow();
  });
});
