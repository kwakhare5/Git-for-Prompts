import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createHash, createHmac, randomUUID } from 'crypto';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { prompts, webhooks } from '@/db/schema';
import { fireWebhooks, type WebhookPayload } from '@/lib/webhooks';
import { createWebhook, deleteWebhook, listWebhooks } from '@/lib/actions/webhooks';

const clerkState = vi.hoisted(() => ({ userId: '' }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: clerkState.userId }),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const RUN = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_A = `user_webhooks_a_${RUN}`;
const OWNER_B = `user_webhooks_b_${RUN}`;
const OWNER_IDS = [OWNER_A, OWNER_B];

const PUBLIC_URL = 'https://93.184.216.34/hooks/global';
const PROMPT_URL = 'https://93.184.216.34/hooks/prompt';
const PRIVATE_URL = 'https://127.0.0.1/hooks/private';
const OTHER_OWNER_URL = 'https://1.1.1.1/hooks/other';

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

let promptAId: string;
let promptBId: string;
let fetchMock: import('vitest').Mock<FetchLike>;
const originalFetch = globalThis.fetch;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function expectedSignature(secret: string, payload: unknown): string {
  return `sha256=${createHmac('sha256', sha256(secret)).update(JSON.stringify(payload)).digest('hex')}`;
}

async function seedPrompt(ownerId: string, label: string): Promise<string> {
  const [row] = await db
    .insert(prompts)
    .values({ ownerId, name: `${label}-${randomUUID()}` })
    .returning({ id: prompts.id });
  return row.id;
}

async function seedStoredHook(params: {
  ownerId: string;
  url: string;
  secret: string;
  promptId?: string | null;
  label?: string;
}): Promise<string> {
  const [row] = await db
    .insert(webhooks)
    .values({
      ownerId: params.ownerId,
      url: params.url,
      secretHash: sha256(params.secret),
      promptId: params.promptId ?? null,
      label: params.label ?? 'test hook',
    })
    .returning({ id: webhooks.id });
  return row.id;
}

function callUrl(input: string | URL | Request): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function callFor(url: string): { init: RequestInit | undefined } {
  const call = fetchMock.mock.calls.find(([input]) => callUrl(input) === url);
  if (!call) throw new Error(`No fetch call for ${url}`);
  return { init: call[1] };
}

beforeAll(async () => {
  promptAId = await seedPrompt(OWNER_A, 'webhook-a');
  promptBId = await seedPrompt(OWNER_B, 'webhook-b');
});

beforeEach(async () => {
  clerkState.userId = OWNER_A;
  await db.delete(webhooks).where(inArray(webhooks.ownerId, OWNER_IDS));
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.delete(webhooks).where(inArray(webhooks.ownerId, OWNER_IDS));
  await db.delete(prompts).where(inArray(prompts.ownerId, OWNER_IDS));
});

describe('createWebhook URL and ownership checks', () => {
  it('rejects non-HTTPS URLs', async () => {
    await expect(createWebhook({ url: 'http://93.184.216.34/hooks/a' })).rejects.toThrow(
      'Invalid webhook URL'
    );
  });

  it('rejects private, credentialed, metadata, and non-443 URLs', async () => {
    const blocked = [
      'https://127.0.0.1/hooks/a',
      'https://169.254.169.254/latest/meta-data',
      'https://user:pass@93.184.216.34/hooks/a',
      'https://93.184.216.34:8443/hooks/a',
    ];

    for (const url of blocked) {
      await expect(createWebhook({ url })).rejects.toThrow('Invalid webhook URL');
    }
  });

  it('stores only a hash of the secret and returns the secret once', async () => {
    const created = await createWebhook({ url: PUBLIC_URL, label: 'Global' });

    expect(created.secret).toMatch(/^gfp_whsec_[a-f0-9]{48}$/);

    const [stored] = await db
      .select({ secretHash: webhooks.secretHash })
      .from(webhooks)
      .where(eq(webhooks.id, created.id));

    expect(stored.secretHash).toHaveLength(64);
    expect(stored.secretHash).toBe(sha256(created.secret));
    expect(stored.secretHash).not.toBe(created.secret);
  });

  it('lists only the signed-in user’s webhooks', async () => {
    await createWebhook({ url: PUBLIC_URL, label: 'Mine' });
    await seedStoredHook({ ownerId: OWNER_B, url: OTHER_OWNER_URL, secret: 'other-secret' });

    const listed = await listWebhooks();

    expect(listed).toHaveLength(1);
    expect(listed[0].url).toBe(PUBLIC_URL);
  });

  it('rejects a prompt owned by another user', async () => {
    await expect(
      createWebhook({ url: PUBLIC_URL, promptId: promptBId, label: 'Cross-tenant' })
    ).rejects.toThrow('Prompt not found or access denied');
  });

  it('accepts a prompt owned by the caller', async () => {
    const created = await createWebhook({
      url: PUBLIC_URL,
      promptId: promptAId,
      label: 'Own prompt',
    });

    const listed = await listWebhooks();
    expect(listed).toHaveLength(1);
    expect(listed[0].id).toBe(created.id);
    expect(listed[0].promptId).toBe(promptAId);
  });

  it('deletes an owned webhook', async () => {
    const created = await createWebhook({ url: PUBLIC_URL, label: 'Delete me' });
    expect(await listWebhooks()).toHaveLength(1);

    await deleteWebhook({ webhookId: created.id });

    expect(await listWebhooks()).toHaveLength(0);
  });
});

describe('fireWebhooks delivery', () => {
  it('delivers only matching hooks, with a pinned URL and a SHA-256-keyed signature', async () => {
    const globalSecret = 'global-secret';
    const promptSecret = 'prompt-secret';

    await seedStoredHook({ ownerId: OWNER_A, url: PUBLIC_URL, secret: globalSecret });
    await seedStoredHook({
      ownerId: OWNER_A,
      url: PROMPT_URL,
      secret: promptSecret,
      promptId: promptAId,
    });
    await seedStoredHook({ ownerId: OWNER_A, url: PRIVATE_URL, secret: 'private-secret' });
    await seedStoredHook({ ownerId: OWNER_B, url: OTHER_OWNER_URL, secret: 'other-secret' });

    fetchMock = vi.fn<FetchLike>(async () => new Response('ok', { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const payload: WebhookPayload = {
      event: 'version.created',
      promptId: promptAId,
      promptName: 'Test Prompt',
      versionId: randomUUID(),
      versionNumber: 1,
      commitMessage: 'First version',
      variables: ['name'],
      createdAt: new Date('2026-12-06T12:00:00.000Z'),
    };

    await fireWebhooks(OWNER_A, payload);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const urls = fetchMock.mock.calls.map(([input]) => callUrl(input));
    expect(urls).toContain(PUBLIC_URL);
    expect(urls).toContain(PROMPT_URL);
    expect(urls).not.toContain(PRIVATE_URL);
    expect(urls).not.toContain(OTHER_OWNER_URL);

    const globalInit = callFor(PUBLIC_URL).init;
    expect(globalInit?.method).toBe('POST');
    expect(globalInit?.redirect).toBe('manual');
    expect(globalInit?.body).toBe(JSON.stringify(payload));
    const globalHeaders = new Headers(globalInit?.headers);
    expect(globalHeaders.get('X-GFP-Event')).toBe('version.created');
    expect(globalHeaders.get('X-GFP-Signature')).toBe(expectedSignature(globalSecret, payload));
    expect(globalHeaders.get('Host')).toBe('93.184.216.34');

    const promptInit = callFor(PROMPT_URL).init;
    const promptHeaders = new Headers(promptInit?.headers);
    expect(promptHeaders.get('X-GFP-Signature')).toBe(expectedSignature(promptSecret, payload));
  });

  it('absorbs delivery failures without rejecting the save', async () => {
    await seedStoredHook({ ownerId: OWNER_A, url: PUBLIC_URL, secret: 'failure-secret' });

    fetchMock = vi.fn<FetchLike>(async () => {
      throw new Error('network down');
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const payload: WebhookPayload = {
      event: 'version.created',
      promptId: promptAId,
      promptName: 'Test Prompt',
      versionId: randomUUID(),
      versionNumber: 2,
      commitMessage: null,
      variables: [],
      createdAt: new Date('2026-12-06T12:00:00.000Z'),
    };

    await expect(fireWebhooks(OWNER_A, payload)).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('does nothing when no hooks match', async () => {
    fetchMock = vi.fn<FetchLike>(async () => new Response('ok', { status: 200 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await fireWebhooks(OWNER_A, {
      event: 'version.created',
      promptId: promptBId,
      promptName: 'Other Prompt',
      versionId: randomUUID(),
      versionNumber: 1,
      commitMessage: null,
      variables: [],
      createdAt: new Date('2026-12-06T12:00:00.000Z'),
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
