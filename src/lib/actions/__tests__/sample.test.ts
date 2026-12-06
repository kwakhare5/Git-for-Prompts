/**
 * Integration tests for the one-click starter bundle server action.
 *
 * Requires a running local Postgres database (DATABASE_URL is pinned to
 * localhost by vitest.config.ts). Auth is mocked at the Clerk boundary;
 * the action itself runs against the real database.
 *
 * Covers: createSamplePrompt name selection (unique index on
 *         (owner_id, name) must not collide on repeat use), version 1 and
 *         initial test case creation, and the auth gate.
 */

import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
import { randomUUID } from 'crypto';
import { count, eq, inArray } from 'drizzle-orm';
import type { db as dbInstance } from '@/db';
import type * as schemaTypes from '@/db/schema';
import type { createSamplePrompt as createSamplePromptFn } from '../sample';

// ─── Mocks (boundary only: Clerk + Next cache) ───────────────────────────────

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { auth } from '@clerk/nextjs/server';

dotenv.config({ path: '.env.local' });

// ─── Test state ───────────────────────────────────────────────────────────────

let db: typeof dbInstance;
let schema: typeof schemaTypes;
let createSamplePrompt: typeof createSamplePromptFn;

type AuthResult = ReturnType<typeof auth> extends Promise<infer T> ? T : never;

describe('createSamplePrompt', () => {
  // Unique per run: the local DB may already hold code-reviewer-v3 rows under
  // other owners, so this run must never see or touch them.
  const RUN_ID = `${Date.now()}_${randomUUID().slice(0, 8)}`;
  const TEST_USER_ID = `user_clerk_sample_bundle_${RUN_ID}`;

  beforeAll(async () => {
    // Force the in-process rate limiter — no calls to Upstash from tests.
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const dbModule = await import('@/db');
    const schemaModule = await import('@/db/schema');
    const sampleModule = await import('../sample');

    db = dbModule.db;
    schema = schemaModule;
    createSamplePrompt = sampleModule.createSamplePrompt;

    vi.mocked(auth).mockResolvedValue({ userId: TEST_USER_ID } as AuthResult);
  });

  afterAll(async () => {
    if (!db) return;

    // Cleanup scoped to this run's unique owner id. Errors are not swallowed.
    await db.delete(schema.prompts).where(eq(schema.prompts.ownerId, TEST_USER_ID));

    const [remaining] = await db
      .select({ count: count() })
      .from(schema.prompts)
      .where(eq(schema.prompts.ownerId, TEST_USER_ID));
    expect(Number(remaining.count)).toBe(0);
  });

  it('creates three prompts with distinct names for the same owner', async () => {
    const first = await createSamplePrompt();
    const second = await createSamplePrompt();
    const third = await createSamplePrompt();

    const ids = [first.id, second.id, third.id];
    expect(new Set(ids).size).toBe(3);

    const rows = await db
      .select()
      .from(schema.prompts)
      .where(inArray(schema.prompts.id, ids));

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.name).sort()).toEqual([
      'code-reviewer-v3',
      'code-reviewer-v3-2',
      'code-reviewer-v3-3',
    ]);
    expect(rows.every((row) => row.ownerId === TEST_USER_ID)).toBe(true);
    expect(rows.every((row) => row.currentVersionId !== null)).toBe(true);

    for (const row of rows) {
      const versionRows = await db
        .select()
        .from(schema.versions)
        .where(eq(schema.versions.promptId, row.id));

      expect(versionRows).toHaveLength(1);
      expect(versionRows[0].versionNumber).toBe(1);
      expect(versionRows[0].commitMessage).toBe('Initial code reviewer bundle commit');
      expect(versionRows[0].createdBy).toBe(TEST_USER_ID);
      expect(row.currentVersionId).toBe(versionRows[0].id);

      const caseRows = await db
        .select()
        .from(schema.testCases)
        .where(eq(schema.testCases.promptId, row.id));

      expect(caseRows).toHaveLength(1);
      expect(caseRows[0].name).toBe('Security Vulnerability Test Case');
    }
  });

  it('rejects unauthenticated callers with Unauthorized', async () => {
    vi.mocked(auth).mockResolvedValueOnce({ userId: null } as AuthResult);

    await expect(createSamplePrompt()).rejects.toThrow('Unauthorized');
  });
});
