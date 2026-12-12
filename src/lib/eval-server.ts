import { NextRequest, NextResponse } from 'next/server';
import type { z } from 'zod';
import {
  executeAttemptBackfill,
  type AttemptBackfillPlan,
  type EvaluationQuota,
  type Attempt,
  type Prompt,
  type TestCase,
  type Version,
} from '@gfp/core';
import { assertEvalCredentials, createEvalProviders } from '@/lib/ai-provider';
import { getAuthUserId } from '@/lib/auth';
import { createPostgresStorage, type PostgresStorageAdapter } from '@/lib/db-storage';
import { checkRateLimit, getRateLimitHeaders } from '@/lib/rate-limit';

export type AuthorizedEvalContext<T> =
  | { ok: false; response: NextResponse }
  | {
      ok: true;
      userId: string;
      storage: PostgresStorageAdapter;
      prompt: Prompt;
      data: T;
      headers: Record<string, string>;
    };

export async function authorizeEvalRequest<T extends { promptId: string }>(
  req: NextRequest,
  schema: z.ZodType<T>
): Promise<AuthorizedEvalContext<T>> {
  const userId = await getAuthUserId();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const rateLimit = await checkRateLimit(`expensive:${userId}`);
  const headers = getRateLimitHeaders(rateLimit);
  if (!rateLimit.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before running more evaluations.' },
        { status: 429, headers }
      ),
    };
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400, headers }
      ),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid request payload.' },
        { status: 400, headers }
      ),
    };
  }

  const storage = createPostgresStorage(userId);
  const prompt = await storage.getPrompt(parsed.data.promptId);
  if (!prompt) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Prompt not found or access denied.' },
        { status: 404, headers }
      ),
    };
  }

  return {
    ok: true,
    userId,
    storage,
    prompt,
    data: parsed.data,
    headers,
  };
}

export function createNdjsonStreamResponse(
  handler: (emit: (event: unknown) => void) => Promise<void>,
  extraHeaders: Record<string, string> = {}
): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const emit = (event: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };

      try {
        await handler(emit);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Evaluation stream failed';
        emit({ type: 'error', error: message });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed by client abort
          }
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      ...extraHeaders,
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}

export async function runPlannedVersionAttempts(params: {
  storage: PostgresStorageAdapter;
  version: Version;
  plan: AttemptBackfillPlan<TestCase, Attempt>;
  providers: ReturnType<typeof createEvalProviders>;
  quota?: EvaluationQuota;
  signal?: AbortSignal;
  onAttemptSaved?: (attempt: Attempt, completed: number) => void | Promise<void>;
}) {
  const { storage, version, plan, providers, quota, signal, onAttemptSaved } = params;
  if (plan.totalRuns > 0 && !quota?.error) assertEvalCredentials(providers.config);

  return executeAttemptBackfill(plan, {
    versionId: version.id,
    bundle: version.bundle,
    content: version.content,
    execProvider: providers.execProvider,
    judgeProvider: providers.judgeProvider,
    models: providers.config,
    quota,
    signal,
  }, async (attempt, completed) => {
    const saved = await storage.appendEvaluationAttempt(attempt);
    await onAttemptSaved?.(saved, completed);
    return saved;
  });
}
