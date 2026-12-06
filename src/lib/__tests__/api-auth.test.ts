import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { authenticateApiKey, touchApiKeyLastUsed } from '../api-auth';
import { NextRequest } from 'next/server';
import { db } from '@/db';
import { apiKeys } from '@/db/schema';
import { randomUUID } from 'crypto';
import { count, eq, inArray } from 'drizzle-orm';
import { createHash } from 'crypto';

describe('API Key Authentication & Scope Verification (Real DB)', () => {
  // Unique per run: fixed tokens/hashes used to collide with rows left behind
  // by a crashed previous run (unique index on key_lookup_hash) and blocked
  // seeding. Owner IDs are unique per run too, so cleanup is precisely scoped.
  const RUN_ID = `${Date.now()}_${randomUUID().slice(0, 8)}`;

  const OWNER_VALID = `user_valid_${RUN_ID}`;
  const OWNER_LEGACY = `user_legacy_${RUN_ID}`;
  const OWNER_READONLY = `user_readonly_${RUN_ID}`;
  const OWNER_REVOKED = `user_revoked_${RUN_ID}`;
  const OWNER_EXPIRED = `user_expired_${RUN_ID}`;
  const OWNER_THROTTLE = `user_throttle_${RUN_ID}`;

  const OWNER_IDS = [OWNER_VALID, OWNER_LEGACY, OWNER_READONLY, OWNER_REVOKED, OWNER_EXPIRED, OWNER_THROTTLE];

  const rawValidToken = `gfp_live_valid_${RUN_ID}`;
  const validLookupHash = createHash('sha256').update(rawValidToken).digest('hex');

  const rawLegacyToken = `gfp_live_legacy_${RUN_ID}`;
  const legacyLookupHash = createHash('sha256').update(rawLegacyToken).digest('hex');

  const rawScopedToken = `gfp_live_read_only_${RUN_ID}`;
  const scopedLookupHash = createHash('sha256').update(rawScopedToken).digest('hex');

  const rawRevokedToken = `gfp_live_revoked_${RUN_ID}`;
  const revokedLookupHash = createHash('sha256').update(rawRevokedToken).digest('hex');

  const rawExpiredToken = `gfp_live_expired_${RUN_ID}`;
  const expiredLookupHash = createHash('sha256').update(rawExpiredToken).digest('hex');

  const rawThrottleToken = `gfp_live_throttle_${RUN_ID}`;

  let throttleKeyId: string;

  beforeAll(async () => {
    // 1. Seed valid active key
    await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_VALID,
        name: 'Valid Key',
        keyLookupHash: validLookupHash,
        keyPrefix: 'gfp_live_',
        scopes: ['prompts:read', 'prompts:write'],
      })
      .returning();

    // 2. Seed legacy key with empty scopes
    await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_LEGACY,
        name: 'Legacy Key',
        keyLookupHash: legacyLookupHash,
        keyPrefix: 'gfp_live_',
        scopes: [],
      })
      .returning();

    // 3. Seed read-only key
    await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_READONLY,
        name: 'Read-only Key',
        keyLookupHash: scopedLookupHash,
        keyPrefix: 'gfp_live_',
        scopes: ['prompts:read'],
      })
      .returning();

    // 4. Seed revoked key
    await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_REVOKED,
        name: 'Revoked Key',
        keyLookupHash: revokedLookupHash,
        keyPrefix: 'gfp_live_',
        revokedAt: new Date(Date.now() - 3600_000),
        scopes: ['prompts:read'],
      })
      .returning();

    // 5. Seed expired key
    await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_EXPIRED,
        name: 'Expired Key',
        keyLookupHash: expiredLookupHash,
        keyPrefix: 'gfp_live_',
        scopes: ['prompts:read'],
        expiresAt: new Date(Date.now() - 10_000),
      })
      .returning();

    // 6. Seed key for touch throttling
    const [throttleKey] = await db
      .insert(apiKeys)
      .values({
        ownerId: OWNER_THROTTLE,
        name: 'Throttle Key',
        keyLookupHash: createHash('sha256').update(rawThrottleToken).digest('hex'),
        keyPrefix: 'gfp_live_',
        lastUsedAt: new Date(Date.now() - 2 * 60 * 1000), // 2 mins ago
      })
      .returning();
    throttleKeyId = throttleKey.id;
  });

  afterAll(async () => {
    // Scoped to this run's unique owner IDs; errors are NOT swallowed.
    await db.delete(apiKeys).where(inArray(apiKeys.ownerId, OWNER_IDS));

    const [remaining] = await db
      .select({ count: count() })
      .from(apiKeys)
      .where(inArray(apiKeys.ownerId, OWNER_IDS));
    expect(Number(remaining.count)).toBe(0);
  });

  it('rejects missing or malformed Authorization header', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest');
    const res = await authenticateApiKey(req);
    expect(res).toHaveProperty('status', 401);
  });

  it('rejects oversized Authorization header (>512 bytes)', async () => {
    const hugeToken = 'gfp_live_' + 'a'.repeat(600);
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest', {
      headers: { Authorization: `Bearer ${hugeToken}` },
    });
    const res = await authenticateApiKey(req);
    expect(res).toHaveProperty('status', 401);
  });

  it('authenticates valid active key with matching scope against real database', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest', {
      headers: { Authorization: `Bearer ${rawValidToken}` },
    });

    const res = await authenticateApiKey(req, 'prompts:read');
    expect(res).not.toHaveProperty('status');
    expect(res).toEqual({
      ownerId: OWNER_VALID,
      keyId: expect.any(String),
      scopes: ['prompts:read', 'prompts:write'],
    });
  });

  it('provides backward compatibility for legacy keys with empty scopes', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest', {
      headers: { Authorization: `Bearer ${rawLegacyToken}` },
    });

    const res = await authenticateApiKey(req, 'prompts:read');
    expect(res).not.toHaveProperty('status');
    expect(res).toHaveProperty('ownerId', OWNER_LEGACY);
    expect((res as { scopes: string[] }).scopes).toEqual(['prompts:read', 'prompts:write', 'versions:write']);
  });

  it('rejects key missing the required scope', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/versions', {
      headers: { Authorization: `Bearer ${rawScopedToken}` },
    });

    const res = await authenticateApiKey(req, 'versions:write');
    expect(res).toHaveProperty('status', 403);
  });

  it('rejects revoked keys with 401 status', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest', {
      headers: { Authorization: `Bearer ${rawRevokedToken}` },
    });

    const res = await authenticateApiKey(req, 'prompts:read');
    expect(res).toHaveProperty('status', 401);
  });

  it('rejects expired keys with 401 status', async () => {
    const req = new NextRequest('https://example.com/api/v1/prompts/123/latest', {
      headers: { Authorization: `Bearer ${rawExpiredToken}` },
    });

    const res = await authenticateApiKey(req, 'prompts:read');
    expect(res).toHaveProperty('status', 401);
  });

  it('throttles lastUsedAt updates within 10-minute window by inspecting database state', async () => {
    // 1. Key was updated 2 mins ago -> should NOT change in database
    const initialKey = await db.select().from(apiKeys).where(eq(apiKeys.id, throttleKeyId));
    const initialTimestamp = initialKey[0].lastUsedAt!;

    await touchApiKeyLastUsed(throttleKeyId, initialTimestamp);

    const afterNoOp = await db.select().from(apiKeys).where(eq(apiKeys.id, throttleKeyId));
    expect(afterNoOp[0].lastUsedAt?.getTime()).toBe(initialTimestamp.getTime());

    // 2. Set key to 15 mins ago in database -> touchApiKeyLastUsed SHOULD update it to now
    const oldTimestamp = new Date(Date.now() - 15 * 60 * 1000);
    await db.update(apiKeys).set({ lastUsedAt: oldTimestamp }).where(eq(apiKeys.id, throttleKeyId));

    await touchApiKeyLastUsed(throttleKeyId, oldTimestamp);

    const afterUpdate = await db.select().from(apiKeys).where(eq(apiKeys.id, throttleKeyId));
    expect(afterUpdate[0].lastUsedAt!.getTime()).toBeGreaterThan(Date.now() - 5000);
  });
});
