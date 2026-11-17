import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GROQ_URL, type NewAttemptInput } from '@gfp/core';
import { db } from '@/db';
import { evaluationLeases, prompts } from '@/db/schema';
import { createPostgresStorage } from '@/lib/db-storage';
import { EVAL_LEASE_HEARTBEAT_MS } from '@/lib/eval-lease';
import { POST as run } from '@/app/api/evals/run/route';
import { POST as compare } from '@/app/api/evals/compare/route';
import { POST as bisect } from '@/app/api/evals/bisect/route';
import { POST as judgeCheck } from '@/app/api/evals/judge-check/route';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));

import { auth } from '@clerk/nextjs/server';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

function request(body: Record<string, unknown>, signal?: AbortSignal): NextRequest {
  return new NextRequest('http://localhost/api/evals', {
    method: 'POST',
    body: JSON.stringify(body),
    signal,
  });
}

async function events(response: Response): Promise<unknown[]> {
  expect(response.status).toBe(200);
  return (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
}

function evaluationFixture() {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  const owner = `user_eval_${randomUUID()}`;
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  return { owner, storage: createPostgresStorage(owner) };
}

async function createEvalPrompt(fixture: ReturnType<typeof evaluationFixture>, split: 'dev' | 'held_out' = 'dev') {
  const { owner, storage } = fixture;
  const prompt = await storage.createPrompt({ name: randomUUID(), description: null, currentVersionId: null });
  const version = await storage.insertVersion({
    promptId: prompt.id, versionNumber: 1, bundle: null, content: '{{input}}',
    variables: ['input'], createdBy: owner, commitMessage: null,
  });
  await storage.bulkCreateTestCases([{
    promptId: prompt.id, name: 'First case', inputText: 'hello',
    expectedCriteria: 'Say hello', split,
  }]);
  return {
    prompt, version,
    body: {
      promptId: prompt.id, versionId: version.id, runsPerCase: 1, split,
      execProvider: 'groq', execModel: 'execute', judgeProvider: 'groq', judgeModel: 'judge',
    },
  };
}

function reply(model: string) {
  const content = model === 'judge' ? '{"passed":true,"reason":"ok"}' : 'hello';
  return Response.json({ model, choices: [{ message: { content } }] });
}

it('rejects other evaluation routes for an active prompt and permits a different prompt', async () => {
  const fixture = evaluationFixture();
  const { owner, storage } = fixture;
  const { prompt, version, body } = await createEvalPrompt(fixture, 'held_out');
  const other = await createEvalPrompt(fixture);
  const gate = Promise.withResolvers<void>();
  const entered = Promise.withResolvers<void>();
  let active: Response | undefined;
  const overlaps: Response[] = [];
  try {
    const secondVersion = await storage.insertVersion({
      promptId: prompt.id, versionNumber: 2, bundle: null, content: '{{input}}',
      variables: ['input'], createdBy: owner, commitMessage: null,
    });
    await storage.bulkCreateTestCases([{
      promptId: prompt.id, name: 'Dev case', inputText: 'hello',
      expectedCriteria: 'Say hello', split: 'dev',
    }]);
    const provider = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(GROQ_URL);
      const { model } = JSON.parse(String(init.body)) as { model: string };
      if (model === 'execute') {
        entered.resolve();
        await gate.promise;
      }
      return reply(model);
    });
    vi.stubGlobal('fetch', provider);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    active = await run(request(body));
    await entered.promise;
    await db.update(evaluationLeases)
      .set({ expiresAt: sql`clock_timestamp() + interval '10 seconds'` })
      .where(eq(evaluationLeases.promptId, prompt.id));
    vi.advanceTimersByTime(EVAL_LEASE_HEARTBEAT_MS);
    await vi.waitFor(async () => {
      const [lease] = await db.select({ expiresAt: evaluationLeases.expiresAt })
        .from(evaluationLeases).where(eq(evaluationLeases.promptId, prompt.id));
      expect(lease.expiresAt.getTime()).toBeGreaterThan(Date.now() + 30_000);
    });
    overlaps.push(...await Promise.all([
      run(request(body)),
      compare(request({ ...body, versionAId: version.id, versionBId: secondVersion.id })),
      bisect(request({ ...body, goodVersionNumber: 1, badVersionNumber: 2 })),
      judgeCheck(request(body)),
    ]));
    for (const response of overlaps) {
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: expect.stringMatching(/already running/i) });
    }
    expect(provider).toHaveBeenCalledTimes(1);
    expect((await events(await run(request({ ...other.body, execModel: 'other-execute' })))).at(-1))
      .toMatchObject({ type: 'done', remainingRuns: 0 });
    expect(provider).toHaveBeenCalledTimes(3);
    gate.resolve();
    expect((await events(active)).at(-1)).toMatchObject({ type: 'done', remainingRuns: 0 });
    expect(await storage.listCompareReports(prompt.id)).toHaveLength(0);
    expect(await storage.listHeldOutRuns(prompt.id)).toHaveLength(1);
    expect((await events(await run(request(body))))[0]).toMatchObject({
      type: 'start', newCalls: { execution: 0, judge: 0 },
    });
    expect(provider).toHaveBeenCalledTimes(4);
    expect(await storage.listAttempts(version.id)).toHaveLength(1);
  } finally {
    gate.resolve();
    await Promise.all([active, ...overlaps].map((response) =>
      response && !response.bodyUsed ? response.text() : undefined
    ));
    await db.delete(prompts).where(eq(prompts.id, prompt.id));
    await db.delete(prompts).where(eq(prompts.id, other.prompt.id));
  }
});

it.each(['abort', 'cancel'] as const)('resumes saved work after stream %s', async (interruption) => {
  const fixture = evaluationFixture();
  const { prompt, version, body } = await createEvalPrompt(fixture);
  const controller = new AbortController();
  const entered = Promise.withResolvers<void>();
  let pause = false;
  let active: Response | undefined;
  let providerSignal: AbortSignal | null | undefined;
  try {
    const provider = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(GROQ_URL);
      const { model } = JSON.parse(String(init.body)) as { model: string };
      if (pause) {
        providerSignal = init.signal;
        entered.resolve();
        await new Promise<never>((_, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
        });
      }
      return reply(model);
    });
    vi.stubGlobal('fetch', provider);
    expect((await events(await run(request(body)))).at(-1)).toMatchObject({ type: 'done' });
    const resume = { ...body, runsPerCase: 2 };
    pause = true;
    active = await run(request(resume, controller.signal));
    await entered.promise;
    if (interruption === 'abort') {
      controller.abort();
      expect((await events(active)).at(-1)).toMatchObject({ type: 'error' });
    } else {
      await active.body?.cancel();
    }
    expect(providerSignal?.aborted).toBe(true);
    expect(await fixture.storage.listAttempts(version.id)).toHaveLength(1);
    pause = false;
    const result = await events(await run(request(resume)));
    expect(result[0]).toMatchObject({ type: 'start', newCalls: { execution: 1, judge: 1 } });
    expect(result.at(-1)).toMatchObject({ type: 'done', remainingRuns: 0 });
    expect(provider).toHaveBeenCalledTimes(5);
    expect(await fixture.storage.listAttempts(version.id)).toHaveLength(2);
  } finally {
    controller.abort();
    if (active && !active.bodyUsed) await active.body?.cancel();
    await db.delete(prompts).where(eq(prompts.id, prompt.id));
  }
});

it('reclaims an expired lease and fences the displaced evaluation', async () => {
  const fixture = evaluationFixture();
  const { prompt, version, body } = await createEvalPrompt(fixture);
  const first = Promise.withResolvers<void>();
  const firstEntered = Promise.withResolvers<void>();
  const successor = Promise.withResolvers<void>();
  const successorEntered = Promise.withResolvers<void>();
  const streams: Response[] = [];
  try {
    let executions = 0;
    const provider = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(GROQ_URL);
      const { model } = JSON.parse(String(init.body)) as { model: string };
      if (model === 'execute') {
        if (++executions === 1) {
          firstEntered.resolve();
          await first.promise;
        } else {
          successorEntered.resolve();
          await successor.promise;
        }
      }
      return reply(model);
    });
    vi.stubGlobal('fetch', provider);
    const stale = await run(request(body));
    streams.push(stale);
    await firstEntered.promise;
    await db.update(evaluationLeases)
      .set({ expiresAt: sql`clock_timestamp() - interval '1 second'` })
      .where(eq(evaluationLeases.promptId, prompt.id));
    const next = await run(request(body));
    streams.push(next);
    expect(next.status).toBe(200);
    await successorEntered.promise;
    first.resolve();
    expect((await events(stale)).at(-1)).toMatchObject({ type: 'error', error: expect.stringMatching(/lease expired/i) });
    expect(provider).toHaveBeenCalledTimes(2);
    expect(await fixture.storage.listAttempts(version.id)).toHaveLength(0);
    expect((await run(request(body))).status).toBe(409);
    successor.resolve();
    expect((await events(next)).at(-1)).toMatchObject({ type: 'done' });
    expect(provider).toHaveBeenCalledTimes(3);
    expect(await fixture.storage.listAttempts(version.id)).toHaveLength(1);
  } finally {
    first.resolve();
    successor.resolve();
    await Promise.all(streams.map((response) => !response.bodyUsed ? response.text() : undefined));
    await db.delete(prompts).where(eq(prompts.id, prompt.id));
  }
});

it('uses saved Web models, stops on quota, and backfills only eligible attempts', async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  vi.stubEnv('EXECUTION_MODEL', 'wrong-env-model');
  vi.stubEnv('EVALUATION_MODEL', '');
  vi.stubEnv('EVALUATION_PROVIDER', '');

  const owner = `user_eval_${randomUUID()}`;
  // Clerk is the identity boundary. Auth, routes, and storage below run normally.
  vi.mocked(auth).mockResolvedValue({ userId: owner } as Awaited<ReturnType<typeof auth>>);
  const storage = createPostgresStorage(owner);
  const prompt = await storage.createPrompt({ name: 'Resume test', description: null, currentVersionId: null });
  try {
    const version = await storage.insertVersion({
      promptId: prompt.id,
      versionNumber: 1,
      bundle: {
        systemPrompt: 'Say answer',
        userTemplate: '{{input}}',
        modelConfig: { provider: 'groq', model: 'saved-exec', temperature: 0 },
      },
      content: '{{input}}',
      commitMessage: null,
      variables: ['input'],
      createdBy: owner,
    });
    const [first] = await storage.bulkCreateTestCases(
      ['first', 'second'].map((name) => ({
        promptId: prompt.id,
        name,
        inputText: name,
        expectedCriteria: 'Say answer',
        split: 'dev' as const,
      }))
    );
    const initial: NewAttemptInput = {
      versionId: version.id,
      testCaseId: first.id,
      runNumber: 1,
      status: 'pass',
      actualOutput: 'answer',
      judgeReason: 'ok',
      errorMessage: null,
      execModel: 'groq/saved-exec',
      judgeModel: 'groq/explicit-judge',
      execTokensIn: null,
      execTokensOut: null,
      judgeTokensIn: null,
      judgeTokensOut: null,
      execDurationMs: null,
      judgeDurationMs: null,
    };
    await storage.insertAttempts([
      initial,
      { ...initial, runNumber: 2, status: 'error', errorMessage: 'old error' },
      { ...initial, runNumber: 3, execModel: 'ollama/saved-exec' },
      { ...initial, runNumber: 4, judgeModel: null },
    ]);

    let exhausted = true;
    const models: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(GROQ_URL);
      const { model } = JSON.parse(String(init.body)) as { model: string };
      models.push(model);
      if (exhausted) return Response.json({ error: { message: 'Daily quota exceeded' } }, { status: 429 });
      const content = model === 'explicit-judge' ? '{"passed":true,"reason":"ok"}' : 'answer';
      return Response.json({ model, choices: [{ message: { content } }] });
    }));

    const body = { promptId: prompt.id, versionId: version.id, runsPerCase: 2, judgeModel: 'explicit-judge' };
    const firstRun = await events(await run(request(body)));
    expect(firstRun[0]).toMatchObject({
      type: 'start',
      models: {
        exec: { provider: 'groq', model: 'saved-exec' },
        judge: { provider: 'groq', model: 'explicit-judge' },
      },
      newCalls: { execution: 3, judge: 3 },
    });
    expect(firstRun.at(-1)).toMatchObject({
      type: 'done',
      remainingRuns: 3,
      quotaError: expect.stringMatching(/daily quota/i),
      summary: { passedCount: 1, errorCount: 1 },
    });
    expect(models).toEqual(['saved-exec']);

    exhausted = false;
    models.length = 0;
    const resumed = await events(await run(request(body)));
    expect(resumed.at(-1)).toMatchObject({
      type: 'done',
      remainingRuns: 0,
      summary: { passedCount: 4, errorCount: 0 },
    });
    expect(models.filter((model) => model === 'saved-exec')).toHaveLength(3);
    expect(models.filter((model) => model === 'explicit-judge')).toHaveLength(3);
    const stored = await storage.listAttempts(version.id, first.id);
    expect(stored.map(({ runNumber, status }) => [runNumber, status]))
      .toEqual([[1, 'pass'], [2, 'error'], [3, 'pass'], [4, 'pass'], [5, 'error'], [6, 'pass']]);

    models.length = 0;
    const compared = await events(await compare(request({ ...body, versionAId: version.id, versionBId: version.id })));
    expect(compared[0]).toMatchObject({ type: 'start', newCalls: { execution: 0, judge: 0 } });
    expect(compared.at(-1)).toMatchObject({ type: 'done', remainingRuns: 0 });
    expect(models).toEqual([]);

    const different = await storage.insertVersion({
      promptId: prompt.id,
      versionNumber: 2,
      bundle: {
        systemPrompt: 'Say answer again',
        userTemplate: '{{input}}',
        modelConfig: { provider: 'groq', model: 'another-exec', temperature: 0 },
      },
      content: '{{input}}',
      commitMessage: null,
      variables: ['input'],
      createdBy: owner,
    });
    const compareBody = { ...body, versionAId: version.id, versionBId: different.id };
    expect(await events(await compare(request(compareBody)))).toEqual([{
      type: 'error',
      error: expect.stringContaining('different execution or judge settings'),
    }]);
    expect(models).toEqual([]);

    vi.stubEnv('GROQ_API_KEY', '');
    expect((await events(await compare(request({ ...compareBody, execModel: 'saved-exec' })))).at(-1))
      .toEqual({ type: 'error', error: 'GROQ_API_KEY is not configured' });
    expect(models).toEqual([]);
  } finally {
    await db.delete(prompts).where(eq(prompts.id, prompt.id));
  }
});
