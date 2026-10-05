import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createHash, createHmac, randomUUID } from 'crypto';
import { EventEmitter } from 'node:events';
import type { ClientRequest, ServerResponse } from 'node:http';
import type { RequestOptions } from 'node:https';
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

interface RecordedDelivery {
  options: RequestOptions;
  body: string;
}

// Boundary fake for the delivery transport. fireWebhooks talks to
// node:https.request, so we record the options/body it would send instead of
// touching the network.
const httpsState = vi.hoisted(() => ({
  calls: [] as { options: import('node:https').RequestOptions; body: string }[],
  mode: 'ok' as 'ok' | 'fail',
  responseStatus: 200,
}));

const dnsState = vi.hoisted(() => ({
  lookup: vi.fn<
    (hostname: string, options: { all: boolean }) => Promise<{ address: string; family: number }[]>
  >(),
}));

vi.mock('node:https', () => ({
  request: (
    options: import('node:https').RequestOptions,
    callback?: (res: import('node:http').ServerResponse) => void
  ) => {
    const record: RecordedDelivery = { options, body: '' };
    httpsState.calls.push(record);

    const req = new EventEmitter() as EventEmitter & {
      end: (body?: string) => void;
      destroy: (error?: Error) => void;
    };

    req.end = (body?: string) => {
      record.body = body ?? '';
      if (httpsState.mode === 'fail') {
        const failure = new Error('network down');
        queueMicrotask(() => req.emit('error', failure));
        return;
      }
      if (callback) {
        const res = new EventEmitter() as EventEmitter & {
          statusCode: number;
          resume: () => void;
        };
        res.statusCode = httpsState.responseStatus;
        res.resume = () => {};
        callback(res as unknown as ServerResponse);
        queueMicrotask(() => res.emit('end'));
      }
    };
    req.destroy = (error?: Error) => {
      if (error) queueMicrotask(() => req.emit('error', error));
    };

    return req as unknown as ClientRequest;
  },
}));

vi.mock('dns/promises', () => ({ lookup: dnsState.lookup }));

const RUN = `${Date.now()}_${randomUUID().slice(0, 8)}`;
const OWNER_A = `user_webhooks_a_${RUN}`;
const OWNER_B = `user_webhooks_b_${RUN}`;
const OWNER_IDS = [OWNER_A, OWNER_B];

const PUBLIC_URL = 'https://93.184.216.34/hooks/global';
const PROMPT_URL = 'https://93.184.216.34/hooks/prompt';
const PRIVATE_URL = 'https://127.0.0.1/hooks/private';
const OTHER_OWNER_URL = 'https://1.1.1.1/hooks/other';

let promptAId: string;
let promptBId: string;

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function expectedSignature(secret: string, payload: unknown): string {
  return `sha256=${createHmac('sha256', sha256(secret)).update(JSON.stringify(payload)).digest('hex')}`;
}

function headerOf(options: RequestOptions, name: string): string | undefined {
  const headers = options.headers;
  if (!headers) return undefined;
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== name.toLowerCase()) continue;
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (Array.isArray(value)) return value.join(', ');
    return undefined;
  }
  return undefined;
}

function callForPath(path: string): RecordedDelivery {
  const call = httpsState.calls.find((record) => record.options.path === path);
  if (!call) throw new Error(`No HTTPS request recorded for ${path}`);
  return call;
}

function buildPayload(promptId: string, overrides: Partial<WebhookPayload> = {}): WebhookPayload {
  return {
    event: 'version.created',
    promptId,
    promptName: 'Test Prompt',
    versionId: randomUUID(),
    versionNumber: 1,
    commitMessage: null,
    variables: [],
    createdAt: new Date('2026-12-06T12:00:00.000Z'),
    ...overrides,
  };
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

beforeAll(async () => {
  promptAId = await seedPrompt(OWNER_A, 'webhook-a');
  promptBId = await seedPrompt(OWNER_B, 'webhook-b');
});

beforeEach(async () => {
  clerkState.userId = OWNER_A;
  httpsState.calls.length = 0;
  httpsState.mode = 'ok';
  httpsState.responseStatus = 200;
  dnsState.lookup.mockImplementation(async () => []);
  await db.delete(webhooks).where(inArray(webhooks.ownerId, OWNER_IDS));
});

afterEach(() => {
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
  it('delivers only matching hooks, with a pinned IP, Host header, and SHA-256-keyed signature', async () => {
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

    const payload = buildPayload(promptAId, {
      promptName: 'Test Prompt',
      versionNumber: 1,
      commitMessage: 'First version',
      variables: ['name'],
    });

    await fireWebhooks(OWNER_A, payload);

    expect(httpsState.calls).toHaveLength(2);
    const paths = httpsState.calls.map((call) => call.options.path);
    expect(paths).toContain('/hooks/global');
    expect(paths).toContain('/hooks/prompt');
    expect(paths).not.toContain('/hooks/private');
    expect(paths).not.toContain('/hooks/other');

    for (const call of httpsState.calls) {
      expect(call.options.hostname).toBe('93.184.216.34');
      expect(call.options.port).toBe(443);
      expect(call.options.method).toBe('POST');
      expect(call.options.rejectUnauthorized).toBe(true);
      expect(call.options.timeout).toBe(10_000);
      expect(call.options.servername).toBeUndefined();
      expect(headerOf(call.options, 'Host')).toBe('93.184.216.34');
      expect(headerOf(call.options, 'Content-Type')).toBe('application/json');
      expect(headerOf(call.options, 'X-GFP-Event')).toBe('version.created');
      expect(call.body).toBe(JSON.stringify(payload));
    }

    const globalCall = callForPath('/hooks/global');
    expect(headerOf(globalCall.options, 'X-GFP-Signature')).toBe(
      expectedSignature(globalSecret, payload)
    );

    const promptCall = callForPath('/hooks/prompt');
    expect(headerOf(promptCall.options, 'X-GFP-Signature')).toBe(
      expectedSignature(promptSecret, payload)
    );
  });

  it('uses the original hostname for TLS SNI while connecting to the pinned IP', async () => {
    dnsState.lookup.mockResolvedValueOnce([{ address: '93.184.216.34', family: 4 }]);
    const secret = 'sni-secret';
    const url = 'https://hooks.example.test/hooks/tls?attempt=1';
    await seedStoredHook({ ownerId: OWNER_A, url, secret });

    const payload = buildPayload(promptAId);
    await fireWebhooks(OWNER_A, payload);

    expect(httpsState.calls).toHaveLength(1);
    const [call] = httpsState.calls;
    expect(call.options.hostname).toBe('93.184.216.34');
    expect(call.options.servername).toBe('hooks.example.test');
    expect(call.options.path).toBe('/hooks/tls?attempt=1');
    expect(headerOf(call.options, 'Host')).toBe('hooks.example.test');
    expect(headerOf(call.options, 'X-GFP-Signature')).toBe(expectedSignature(secret, payload));
  });

  it('strips IPv6 brackets from the pinned host and omits SNI for IP literals', async () => {
    await seedStoredHook({
      ownerId: OWNER_A,
      url: 'https://[2606:4700:4700::1111]/hooks/v6',
      secret: 'v6-secret',
    });

    await fireWebhooks(OWNER_A, buildPayload(promptAId));

    expect(httpsState.calls).toHaveLength(1);
    const [call] = httpsState.calls;
    expect(call.options.hostname).toBe('2606:4700:4700::1111');
    expect('servername' in call.options).toBe(false);
    expect(headerOf(call.options, 'Host')).toBe('[2606:4700:4700::1111]');
  });

  it('logs non-2xx responses and still resolves', async () => {
    httpsState.responseStatus = 500;
    await seedStoredHook({ ownerId: OWNER_A, url: PUBLIC_URL, secret: 'status-secret' });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(fireWebhooks(OWNER_A, buildPayload(promptAId))).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('returned 500'));
  });

  it('absorbs delivery failures without rejecting the save', async () => {
    await seedStoredHook({ ownerId: OWNER_A, url: PUBLIC_URL, secret: 'failure-secret' });

    httpsState.mode = 'fail';
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const payload = buildPayload(promptAId, { versionNumber: 2, commitMessage: null });

    await expect(fireWebhooks(OWNER_A, payload)).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });

  it('does nothing when no hooks match', async () => {
    await fireWebhooks(OWNER_A, buildPayload(promptBId, { promptName: 'Other Prompt' }));

    expect(httpsState.calls).toHaveLength(0);
  });
});
