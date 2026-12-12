import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { eq } from 'drizzle-orm';
import { GROQ_URL } from '@gfp/core';
import { db } from '@/db';
import { prompts } from '@/db/schema';
import PromptJudgeCheckPage from '@/app/(dashboard)/dashboard/prompts/[id]/judge-check/page';
import { POST } from '@/app/api/evals/judge-check/route';
import { createPostgresStorage } from '@/lib/db-storage';

const { ownerId } = vi.hoisted(() => ({ ownerId: 'test-judge-check-' + Math.random() }));
const judgeModel = 'llama-3.1-8b-instant';

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: ownerId }),
}));

function renderStudio(page: ReactNode, promptId: string): string {
  const unavailable = () => {
    throw new Error('Navigation is unavailable during server rendering');
  };
  const router: AppRouterInstance = {
    back: unavailable,
    forward: unavailable,
    refresh: unavailable,
    push: unavailable,
    replace: unavailable,
    prefetch: unavailable,
    bfcacheId: 'judge-check-test',
  };
  return renderToStaticMarkup(
    <AppRouterContext.Provider value={router}>
      <PathnameContext.Provider value={`/dashboard/prompts/${promptId}/judge-check`}>
        {page}
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );
}

function judgeCheckRequest(promptId: string): NextRequest {
  return new NextRequest('http://localhost/api/evals/judge-check', {
    method: 'POST',
    body: JSON.stringify({ promptId, execProvider: 'openrouter', judgeProvider: 'groq', judgeModel }),
  });
}

async function readEvents(response: Response): Promise<unknown[]> {
  return (await response.text()).trim().split('\n').map((line): unknown => JSON.parse(line));
}

describe('Judge Check with local PostgreSQL', () => {
  const storage = createPostgresStorage(ownerId);
  let promptId: string | undefined;
  let labeledAttemptId: string;

  beforeEach(async () => {
    const prompt = await storage.createPrompt({
      name: 'Blind review ' + randomUUID(),
      description: null,
      currentVersionId: null,
    });
    promptId = prompt.id;
    const version = await storage.insertVersion({
      promptId,
      versionNumber: 1,
      content: 'Prompt content',
      bundle: null,
      commitMessage: null,
      variables: [],
      createdBy: ownerId,
    });
    const testCase = await storage.createTestCase({
      promptId,
      name: 'Example order',
      inputText: 'Order an apple',
      expectedCriteria: 'Rubric requires a single apple',
      split: 'dev',
    });
    const [savedAttempt] = await storage.insertAttempts([{
      versionId: version.id,
      testCaseId: testCase.id,
      runNumber: 1,
      status: 'fail',
      actualOutput: 'Saved model reply with a single apple',
      judgeReason: 'Original AI reason must stay blind',
      errorMessage: null,
      execModel: null,
      judgeModel: null,
      execTokensIn: null,
      execTokensOut: null,
      judgeTokensIn: null,
      judgeTokensOut: null,
      execDurationMs: null,
      judgeDurationMs: null,
    }]);
    labeledAttemptId = savedAttempt.id;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    if (promptId) await db.delete(prompts).where(eq(prompts.id, promptId));
    promptId = undefined;
  });

  it('sends the output and rubric to the labeling studio without the original AI judgment', async () => {
    const params = Promise.resolve({ id: promptId! });
    const page = await PromptJudgeCheckPage({ params });
    const markup = renderStudio(page, promptId!);
    expect(markup).toContain('Labelled Outputs');
    expect(markup).not.toContain('Human Labeling');
    expect(markup).not.toContain('Repeat flip');
    expect(markup).toContain('Saved model reply with a single apple');
    expect(markup).toContain('Rubric requires a single apple');
    expect(markup).toContain('Pass (P)');
    expect(markup).toContain('Fail (F)');
    expect(markup).toContain('Skip (S)');
    expect(markup).not.toContain('Reveal AI verdict');
    const serialized = JSON.stringify(page);
    expect(serialized).not.toContain('"status":"fail"');
    expect(serialized).not.toContain('Original AI reason must stay blind');

    await storage.upsertHumanLabel(labeledAttemptId, 'pass');
    const resumedPage = await PromptJudgeCheckPage({ params });
    expect(renderStudio(resumedPage, promptId!)).toContain('All 1 saved attempts are labeled.');
    const resumed = JSON.stringify(resumedPage);
    expect(resumed).toContain('"label":"pass"');
    expect(resumed).not.toContain('"status":"fail"');
    expect(resumed).not.toContain('Original AI reason must stay blind');
  });

  it('reports each denominator and partial usage after a judge error', async () => {
    await storage.upsertHumanLabel(labeledAttemptId, 'pass');
    vi.stubEnv('OPENROUTER_API_KEY', '');
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url !== GROQ_URL || typeof init?.body !== 'string') {
        throw new Error('Unexpected request in Judge Check test');
      }
      const criteriaFirst =
        init.body.indexOf('## Evaluation Criteria') < init.body.indexOf('## Actual Output');
      if (criteriaFirst) return new Response('Fixture judge error', { status: 400 });
      return Response.json({
        model: judgeModel,
        choices: [{ message: { content: '{"passed":true,"reason":"Fixture judge reason"}' } }],
        usage: { prompt_tokens: 15 },
      });
    });

    const response = await POST(judgeCheckRequest(promptId!));
    expect(response.status).toBe(200);
    const events = await readEvents(response);
    const doneEvent = events.at(-1) as {
      type: string;
      judgeCheck: { judgeModel: string };
      details: Record<string, unknown>;
    };
    expect(doneEvent).toMatchObject({
      type: 'done',
      judgeCheck: { judgeModel: `groq/${judgeModel}` },
      details: {
        agreement: { sampleSize: 1, errorCount: 0 },
        orderSwap: { validPairs: 0, errorCount: 1 },
        usage: { calls: 2, tokensInKnown: 1, tokensOutKnown: 0 },
      },
    });
    expect(doneEvent.details).not.toHaveProperty('repeat');

    const page = await PromptJudgeCheckPage({ params: Promise.resolve({ id: promptId! }) });
    const markup = renderStudio(page, promptId!);
    expect(markup).toContain('1 valid pair');
    expect(markup).toContain('Valid pair count unavailable');
    expect(markup).toContain('Excluded count unavailable');
    expect(markup).not.toContain('Repeat flip');
    expect(markup).not.toContain('Plain repeat flip rate');
    expect(markup).not.toContain('>0%</div>');
    expect(markup).not.toContain('>0%</td>');
  });

  it('checks the judge credential before starting the stream', async () => {
    await storage.upsertHumanLabel(labeledAttemptId, 'pass');
    vi.stubEnv('GROQ_API_KEY', '');
    const fetch = vi.fn().mockRejectedValue(new Error('Unexpected provider call'));
    vi.stubGlobal('fetch', fetch);

    const response = await POST(judgeCheckRequest(promptId!));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: expect.stringContaining('GROQ_API_KEY') });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stops after a daily quota response and leaves the calibration unsaved', async () => {
    await storage.upsertHumanLabel(labeledAttemptId, 'pass');
    const fetch = vi.fn(async () => new Response('Daily quota reached', { status: 429 }));
    vi.stubGlobal('fetch', fetch);

    const events = await readEvents(await POST(judgeCheckRequest(promptId!)));
    expect(events.at(-1)).toMatchObject({ type: 'error', error: expect.stringContaining('daily quota') });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await storage.listJudgeChecks(promptId!)).toEqual([]);
  });

  it('rejects verdicts returned by a different model and leaves the empty calibration unsaved', async () => {
    await storage.upsertHumanLabel(labeledAttemptId, 'pass');
    vi.stubGlobal('fetch', async () => Response.json({
      model: 'llama-3.3-70b-versatile',
      choices: [{ message: { content: '{"passed":true,"reason":"Unexpected judge"}' } }],
    }));

    const events = await readEvents(await POST(judgeCheckRequest(promptId!)));
    expect(events.at(-1)).toMatchObject({ type: 'error', error: expect.stringContaining('No valid agreement pairs') });
    expect(await storage.listJudgeChecks(promptId!)).toEqual([]);
  });
});
