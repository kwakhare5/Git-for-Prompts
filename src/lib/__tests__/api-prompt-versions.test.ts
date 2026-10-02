import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createHash, randomUUID } from 'crypto';
import { inArray } from 'drizzle-orm';
import { db } from '@/db';
import { apiKeys, prompts } from '@/db/schema';
import { inProcessCounts } from '@/lib/rate-limit';
import { POST } from '@/app/api/v1/prompts/[id]/versions/route';
import { GET as getLatest } from '@/app/api/v1/prompts/[id]/latest/route';

const RUN = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_A = `user_api_versions_a_${RUN}`;
const OWNER_B = `user_api_versions_b_${RUN}`;
const OWNER_IDS = [OWNER_A, OWNER_B];

type SeededKey = { id: string; token: string };
type ErrorBody = { error: string; code: string };
type VersionBody = {
  versionId: string;
  versionNumber: number;
  variables: string[];
  bundle: unknown;
  createdAt: string;
};
type LatestBody = {
  content: string;
  versionNumber: number;
  variables: string[];
  bundle: { systemPrompt: string | null; userTemplate: string } | null;
};

let fullKeyA: SeededKey;
let readOnlyKeyA: SeededKey;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function seedApiKey(ownerId: string, scopes?: string[]): Promise<SeededKey> {
  const token = `gfp_live_${randomUUID().replace(/-/g, '')}`;
  const values = {
    ownerId,
    name: `Version Route Key ${randomUUID()}`,
    keyLookupHash: sha256(token),
    keyPrefix: 'gfp_live_',
    ...(scopes ? { scopes } : {}),
  };
  const [row] = await db.insert(apiKeys).values(values).returning({ id: apiKeys.id });
  return { id: row.id, token };
}

async function seedPrompt(ownerId: string, label: string): Promise<string> {
  const [row] = await db
    .insert(prompts)
    .values({ ownerId, name: `${label}-${randomUUID()}` })
    .returning({ id: prompts.id });
  return row.id;
}

function versionRequest(promptId: string, token: string, body: string): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/prompts/${promptId}/versions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body,
  });
}

function postVersion(promptId: string, token: string, payload: unknown) {
  return POST(versionRequest(promptId, token, JSON.stringify(payload)), {
    params: Promise.resolve({ id: promptId }),
  });
}

function latestRequest(promptId: string, token: string): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/prompts/${promptId}/latest`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeAll(async () => {
  fullKeyA = await seedApiKey(OWNER_A);
  readOnlyKeyA = await seedApiKey(OWNER_A, ['prompts:read']);
});

beforeEach(() => {
  inProcessCounts.clear();
});

afterAll(async () => {
  await db.delete(apiKeys).where(inArray(apiKeys.ownerId, OWNER_IDS));
  await db.delete(prompts).where(inArray(prompts.ownerId, OWNER_IDS));
});

describe('POST /api/v1/prompts/[id]/versions', () => {
  it('creates version 1 with extracted variables and exposes it through /latest', async () => {
    const promptId = await seedPrompt(OWNER_A, 'create');

    const response = await postVersion(promptId, fullKeyA.token, {
      content: 'Hello {{name}}, you are {{role}}.',
      commitMessage: 'First API version',
    });

    expect(response.status).toBe(201);
    const created = await readJson<VersionBody>(response);
    expect(created.versionNumber).toBe(1);
    expect(created.variables).toEqual(['name', 'role']);

    const latest = await getLatest(latestRequest(promptId, fullKeyA.token), {
      params: Promise.resolve({ id: promptId }),
    });
    expect(latest.status).toBe(200);
    const body = await readJson<LatestBody>(latest);
    expect(body.content).toBe('Hello {{name}}, you are {{role}}.');
    expect(body.versionNumber).toBe(1);
  });

  it('increments the version number on each push', async () => {
    const promptId = await seedPrompt(OWNER_A, 'increment');

    const first = await postVersion(promptId, fullKeyA.token, { content: 'v1' });
    const second = await postVersion(promptId, fullKeyA.token, { content: 'v2' });

    expect((await readJson<VersionBody>(first)).versionNumber).toBe(1);
    expect((await readJson<VersionBody>(second)).versionNumber).toBe(2);
  });

  it('accepts a bundle-only payload and derives content and variables from it', async () => {
    const promptId = await seedPrompt(OWNER_A, 'bundle');

    const response = await postVersion(promptId, fullKeyA.token, {
      bundle: {
        systemPrompt: 'You are a billing assistant.',
        userTemplate: 'Handle this request: {{request}}',
        modelConfig: {
          provider: 'groq',
          model: 'llama-3.3-70b-versatile',
          temperature: 0.2,
        },
      },
    });

    expect(response.status).toBe(201);
    const created = await readJson<VersionBody>(response);
    expect(created.variables).toEqual(['request']);

    const latest = await getLatest(latestRequest(promptId, fullKeyA.token), {
      params: Promise.resolve({ id: promptId }),
    });
    const body = await readJson<LatestBody>(latest);
    expect(body.content).toBe('Handle this request: {{request}}');
    expect(body.bundle?.systemPrompt).toBe('You are a billing assistant.');
  });

  it('accepts content exactly at the 100,000 character limit', async () => {
    const promptId = await seedPrompt(OWNER_A, 'limit-ok');
    const content = 'a'.repeat(100_000);

    const response = await postVersion(promptId, fullKeyA.token, { content });

    expect(response.status).toBe(201);

    const latest = await getLatest(latestRequest(promptId, fullKeyA.token), {
      params: Promise.resolve({ id: promptId }),
    });
    expect((await readJson<LatestBody>(latest)).content).toHaveLength(100_000);
  });

  it('rejects content above the 100,000 character limit', async () => {
    const promptId = await seedPrompt(OWNER_A, 'limit-over');

    const response = await postVersion(promptId, fullKeyA.token, {
      content: 'a'.repeat(100_001),
    });

    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).code).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects a commit message above 500 characters', async () => {
    const promptId = await seedPrompt(OWNER_A, 'commit-over');

    const response = await postVersion(promptId, fullKeyA.token, {
      content: 'content',
      commitMessage: 'm'.repeat(501),
    });

    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).code).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects an empty body', async () => {
    const promptId = await seedPrompt(OWNER_A, 'empty');

    const response = await postVersion(promptId, fullKeyA.token, {});

    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).code).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects malformed JSON', async () => {
    const promptId = await seedPrompt(OWNER_A, 'malformed');
    const response = await POST(versionRequest(promptId, fullKeyA.token, '{not-json'), {
      params: Promise.resolve({ id: promptId }),
    });

    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).code).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects a key without versions:write', async () => {
    const promptId = await seedPrompt(OWNER_A, 'scope');

    const response = await postVersion(promptId, readOnlyKeyA.token, { content: 'nope' });

    expect(response.status).toBe(403);
    expect((await readJson<ErrorBody>(response)).code).toBe('INSUFFICIENT_SCOPE');
  });

  it('returns 404 when the prompt belongs to another user', async () => {
    const promptB = await seedPrompt(OWNER_B, 'foreign');

    const response = await postVersion(promptB, fullKeyA.token, { content: 'intrusion' });

    expect(response.status).toBe(404);
    expect((await readJson<ErrorBody>(response)).code).toBe('PROMPT_NOT_FOUND');
  });

  it('returns 404 for a nonexistent prompt', async () => {
    const missing = randomUUID();

    const response = await postVersion(missing, fullKeyA.token, { content: 'content' });

    expect(response.status).toBe(404);
  });

  it('returns 400 for a non-UUID prompt ID', async () => {
    const response = await postVersion('not-a-uuid', fullKeyA.token, { content: 'content' });

    expect(response.status).toBe(400);
  });

  it('returns 429 when the per-key expensive limit is exhausted', async () => {
    const promptId = await seedPrompt(OWNER_A, 'expensive-limit');
    inProcessCounts.set(`expensive:${fullKeyA.id}`, {
      count: 20,
      resetAt: Date.now() + 60_000,
    });

    const response = await postVersion(promptId, fullKeyA.token, { content: 'blocked' });

    expect(response.status).toBe(429);
    expect((await readJson<ErrorBody>(response)).code).toBe('RATE_LIMIT_EXCEEDED');
    expect(response.headers.get('RateLimit-Limit')).toBe('20');
  });
});
