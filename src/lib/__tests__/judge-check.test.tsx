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
    if (promptId) await db.delete(prompts).where(eq(prompts.id, promptId));
    promptId = undefined;
  });

  it('sends the output and rubric to the labeling studio without the original AI judgment', async () => {
    const params = Promise.resolve({ id: promptId! });
    const page = await PromptJudgeCheckPage({ params });
    const markup = renderStudio(page, promptId!);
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
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url !== GROQ_URL || typeof init?.body !== 'string') {
        throw new Error('Unexpected request in Judge Check test');
      }
      const criteriaFirst =
        init.body.indexOf('## Evaluation Criteria') < init.body.indexOf('## Actual Output');
      if (criteriaFirst) return new Response('Fixture judge error', { status: 400 });
      return Response.json({
        model: 'llama-3.1-8b-instant',
        choices: [{ message: { content: '{"passed":true,"reason":"Fixture judge reason"}' } }],
        usage: { prompt_tokens: 15 },
      });
    });

    const response = await POST(new NextRequest('http://localhost/api/evals/judge-check', {
      method: 'POST',
      body: JSON.stringify({ promptId, judgeProvider: 'groq', judgeModel: 'llama-3.1-8b-instant' }),
    }));
    expect(response.status).toBe(200);
    const events = (await response.text()).trim().split('\n').map((line): unknown => JSON.parse(line));
    expect(events.at(-1)).toMatchObject({
      type: 'done',
      details: {
        agreement: { sampleSize: 1, errorCount: 0 },
        orderSwap: { validPairs: 0, errorCount: 1 },
        repeat: { validPairs: 1, errorCount: 0 },
        usage: { calls: 3, tokensInKnown: 2, tokensOutKnown: 0 },
      },
    });

    const page = await PromptJudgeCheckPage({ params: Promise.resolve({ id: promptId! }) });
    const markup = renderStudio(page, promptId!);
    expect(markup).toContain('1 valid pair');
    expect(markup).toContain('Valid pair count unavailable');
    expect(markup).toContain('Excluded count unavailable');
  });
});
