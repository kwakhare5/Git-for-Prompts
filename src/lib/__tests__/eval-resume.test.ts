import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GROQ_URL, type NewAttemptInput } from '@gfp/core';
import { db } from '@/db';
import { prompts } from '@/db/schema';
import { createPostgresStorage } from '@/lib/db-storage';
import { POST as run } from '@/app/api/evals/run/route';
import { POST as compare } from '@/app/api/evals/compare/route';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));

import { auth } from '@clerk/nextjs/server';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

function request(body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost/api/evals', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

async function events(response: Response): Promise<unknown[]> {
  expect(response.status).toBe(200);
  return (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
}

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
