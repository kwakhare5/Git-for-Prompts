import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createHash, randomUUID } from 'crypto';
import { inArray } from 'drizzle-orm';
import { db } from '@/db';
import { apiKeys, prompts } from '@/db/schema';
import { inProcessCounts } from '@/lib/rate-limit';
import { GET, POST } from '@/app/api/v1/prompts/route';

const RUN = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_A = `user_api_prompts_a_${RUN}`;
const OWNER_B = `user_api_prompts_b_${RUN}`;
const OWNER_IDS = [OWNER_A, OWNER_B];

type SeededKey = { id: string; token: string };
type NextRequestInit = NonNullable<ConstructorParameters<typeof NextRequest>[1]>;
type ErrorBody = { error: string; code: string };
type PromptBody = { promptId: string; promptName: string };

let fullKeyA: SeededKey;
let readOnlyKeyA: SeededKey;
let fullKeyB: SeededKey;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function seedApiKey(ownerId: string, scopes?: string[]): Promise<SeededKey> {
  const token = `gfp_live_${randomUUID().replace(/-/g, '')}`;
  const values = {
    ownerId,
    name: `Route Key ${randomUUID()}`,
    keyLookupHash: sha256(token),
    keyPrefix: 'gfp_live_',
    ...(scopes ? { scopes } : {}),
  };
  const [row] = await db.insert(apiKeys).values(values).returning({ id: apiKeys.id });
  return { id: row.id, token };
}

async function seedPrompt(ownerId: string, name: string): Promise<string> {
  const [row] = await db.insert(prompts).values({ ownerId, name }).returning({ id: prompts.id });
  return row.id;
}

function request(path: string, token?: string, init?: NextRequestInit): NextRequest {
  const headers = new Headers(init?.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

beforeAll(async () => {
  fullKeyA = await seedApiKey(OWNER_A);
  readOnlyKeyA = await seedApiKey(OWNER_A, ['prompts:read']);
  fullKeyB = await seedApiKey(OWNER_B);
});

beforeEach(() => {
  inProcessCounts.clear();
});

afterAll(async () => {
  await db.delete(apiKeys).where(inArray(apiKeys.ownerId, OWNER_IDS));
  await db.delete(prompts).where(inArray(prompts.ownerId, OWNER_IDS));
});

describe('GET /api/v1/prompts', () => {
  it('rejects requests without an Authorization header', async () => {
    const response = await GET(request('/api/v1/prompts?name=billing-agent'));

    expect(response.status).toBe(401);
    expect(response.headers.get('RateLimit-Limit')).toBe('60');
    const body = await readJson<ErrorBody>(response);
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('requires the name query parameter', async () => {
    const response = await GET(request('/api/v1/prompts', fullKeyA.token));

    expect(response.status).toBe(400);
    const body = await readJson<ErrorBody>(response);
    expect(body.code).toBe('INVALID_QUERY_PARAMETER');
  });

  it('resolves a prompt owned by the key holder', async () => {
    const name = `billing-agent-${RUN}`;
    const promptId = await seedPrompt(OWNER_A, name);

    const response = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, fullKeyA.token));

    expect(response.status).toBe(200);
    expect(response.headers.get('RateLimit-Remaining')).not.toBeNull();
    const body = await readJson<PromptBody>(response);
    expect(body).toEqual({ promptId, promptName: name });
  });

  it('scopes name resolution to the key holder', async () => {
    const name = `shared-name-${RUN}`;
    const promptAId = await seedPrompt(OWNER_A, name);
    const promptBId = await seedPrompt(OWNER_B, name);

    const forA = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, fullKeyA.token));
    const forB = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, fullKeyB.token));

    expect((await readJson<PromptBody>(forA)).promptId).toBe(promptAId);
    expect((await readJson<PromptBody>(forB)).promptId).toBe(promptBId);
  });

  it('returns 404 for a prompt owned by another user', async () => {
    const name = `owner-a-only-${RUN}`;
    await seedPrompt(OWNER_A, name);

    const response = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, fullKeyB.token));

    expect(response.status).toBe(404);
    expect((await readJson<ErrorBody>(response)).code).toBe('PROMPT_NOT_FOUND');
  });

  it('allows a key with prompts:read to resolve prompts', async () => {
    const name = `read-only-${RUN}`;
    const promptId = await seedPrompt(OWNER_A, name);

    const response = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, readOnlyKeyA.token));

    expect(response.status).toBe(200);
    expect((await readJson<PromptBody>(response)).promptId).toBe(promptId);
  });

  it('returns 429 with Retry-After when the standard limit is exhausted', async () => {
    inProcessCounts.set('api:127.0.0.1', { count: 60, resetAt: Date.now() + 60_000 });

    const response = await GET(request('/api/v1/prompts?name=anything', fullKeyA.token));

    expect(response.status).toBe(429);
    expect(response.headers.get('RateLimit-Remaining')).toBe('0');
    expect(response.headers.get('Retry-After')).not.toBeNull();
    expect((await readJson<ErrorBody>(response)).code).toBe('RATE_LIMIT_EXCEEDED');
  });
});

describe('POST /api/v1/prompts', () => {
  it('creates a prompt owned by the key holder and makes it resolvable', async () => {
    const name = `created-${RUN}`;

    const response = await POST(
      request('/api/v1/prompts', fullKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description: 'Created by API test' }),
      })
    );

    expect(response.status).toBe(201);
    const created = await readJson<PromptBody>(response);
    expect(created.promptName).toBe(name);

    const resolved = await GET(request(`/api/v1/prompts?name=${encodeURIComponent(name)}`, fullKeyA.token));
    expect(resolved.status).toBe(200);
    expect((await readJson<PromptBody>(resolved)).promptId).toBe(created.promptId);
  });

  it('returns 409 with the existing prompt ID when the name is taken', async () => {
    const name = `duplicate-${RUN}`;
    const first = await POST(
      request('/api/v1/prompts', fullKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
    );
    const firstBody = await readJson<PromptBody>(first);

    const second = await POST(
      request('/api/v1/prompts', fullKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
    );

    expect(second.status).toBe(409);
    const body = await readJson<ErrorBody & { promptId: string }>(second);
    expect(body.code).toBe('PROMPT_ALREADY_EXISTS');
    expect(body.promptId).toBe(firstBody.promptId);
  });

  it('rejects a missing name with 400', async () => {
    const response = await POST(
      request('/api/v1/prompts', fullKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: 'No name' }),
      })
    );

    expect(response.status).toBe(400);
    expect((await readJson<ErrorBody>(response)).code).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects a key without prompts:write with 403', async () => {
    const response = await POST(
      request('/api/v1/prompts', readOnlyKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `forbidden-${RUN}` }),
      })
    );

    expect(response.status).toBe(403);
    expect((await readJson<ErrorBody>(response)).code).toBe('INSUFFICIENT_SCOPE');
  });

  it('returns 429 when the standard limit is exhausted', async () => {
    inProcessCounts.set('api:127.0.0.1', { count: 60, resetAt: Date.now() + 60_000 });

    const response = await POST(
      request('/api/v1/prompts', fullKeyA.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `limited-${RUN}` }),
      })
    );

    expect(response.status).toBe(429);
    expect((await readJson<ErrorBody>(response)).code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
