import { describe, it, expect } from 'vitest';
import {
  renderPromptForCase,
  parseJudgeVerdict,
  buildJudgePrompt,
  evaluateWithJudge,
  runEvaluation,
  planAttemptBackfill,
  executeAttemptBackfill,
  summarizeAttemptCosts,
  summarizeAttempts,
  sumNullable,
  formatCostDuration,
  type AIProvider,
  type AIExecuteParams,
  type AIResponse,
} from '../eval.js';
import { wrapTextAsBundle, type PromptBundle } from '../bundle.js';
import type { NewAttemptInput } from '../storage.js';

function makeProvider(
  handler: (params: AIExecuteParams, callIndex: number) => Promise<AIResponse> | AIResponse
): AIProvider {
  let callIndex = 0;
  return {
    async generate(params: AIExecuteParams): Promise<AIResponse> {
      const idx = callIndex;
      callIndex += 1;
      return handler(params, idx);
    },
  };
}

describe('@gfp/core Eval Engine', () => {
  describe('renderPromptForCase', () => {
    it('interpolates {{input}} and {{inputText}} in PromptBundle', () => {
      const rendered1 = renderPromptForCase({
        bundle: wrapTextAsBundle('Parse order: {{input}}'),
        inputText: '2 kg onions',
      });
      expect(rendered1.systemPrompt).toBeNull();
      expect(rendered1.userPrompt).toBe('Parse order: 2 kg onions');

      const rendered2 = renderPromptForCase({
        bundle: wrapTextAsBundle('Parse order: {{inputText}}'),
        inputText: '1 L milk',
      });
      expect(rendered2.userPrompt).toBe('Parse order: 1 L milk');
    });

    it('appends inputText when userPrompt has no matching placeholders', () => {
      const rendered = renderPromptForCase({
        bundle: wrapTextAsBundle('Extract grocery items as JSON.'),
        inputText: '2 kg onions and a litre of milk',
      });
      expect(rendered.userPrompt).toBe(
        'Extract grocery items as JSON.\n\n2 kg onions and a litre of milk'
      );
    });

    it('uses inputText directly when userTemplate is empty', () => {
      const rendered = renderPromptForCase({
        bundle: wrapTextAsBundle(''),
        inputText: '2 kg onions',
      });
      expect(rendered.userPrompt).toBe('2 kg onions');
    });

    it('interpolates JSON object string fields in PromptBundle and preserves modelConfig/responseFormat', () => {
      const bundle: PromptBundle = {
        systemPrompt: 'Store: {{store}}',
        userTemplate: 'Customer {{customer}} wants {{order}}',
        modelConfig: {
          provider: 'groq',
          model: 'llama-3.3-70b-versatile',
          temperature: 0.2,
          maxTokens: 512,
          topP: 0.9,
        },
        responseFormat: { type: 'json_object' },
      };

      const rendered = renderPromptForCase({
        bundle,
        inputText: JSON.stringify({
          store: 'FreshMart',
          customer: 'Asha',
          order: '2 kg onions',
          count: 2,
        }),
      });

      expect(rendered.systemPrompt).toBe('Store: FreshMart');
      expect(rendered.userPrompt).toBe('Customer Asha wants 2 kg onions');
      expect(rendered.temperature).toBe(0.2);
      expect(rendered.maxTokens).toBe(512);
      expect(rendered.topP).toBe(0.9);
      expect(rendered.responseFormat).toEqual({ type: 'json_object' });
    });

    it('still appends inputText to userPrompt when only systemPrompt had a placeholder', () => {
      const bundle: PromptBundle = {
        systemPrompt: 'Context: {{domain}}',
        userTemplate: 'Classify the request.',
        modelConfig: {
          provider: 'groq',
          model: 'llama-3.3-70b-versatile',
          temperature: 0.5,
        },
      };

      const inputText = JSON.stringify({ domain: 'groceries', text: '2 kg onions' });
      const rendered = renderPromptForCase({ bundle, inputText });
      expect(rendered.systemPrompt).toBe('Context: groceries');
      expect(rendered.userPrompt).toBe(`Classify the request.\n\n${inputText}`);
    });
  });

  describe('parseJudgeVerdict (F0 strict isolation)', () => {
    it('parses valid JSON verdicts', () => {
      expect(parseJudgeVerdict('{"passed": true, "reason": "All items extracted"}')).toEqual({
        ok: true,
        passed: true,
        reason: 'All items extracted',
      });

      expect(parseJudgeVerdict('{"passed": false, "reason": "Missed milk"}')).toEqual({
        ok: true,
        passed: false,
        reason: 'Missed milk',
      });
    });

    it('strips optional markdown code fences', () => {
      const fenced = '```json\n{"passed": true, "reason": "Looks good"}\n```';
      expect(parseJudgeVerdict(fenced)).toEqual({
        ok: true,
        passed: true,
        reason: 'Looks good',
      });

      const plainFence = '```\n{"passed": false, "reason": "Wrong quantity"}\n```';
      expect(parseJudgeVerdict(plainFence)).toEqual({
        ok: true,
        passed: false,
        reason: 'Wrong quantity',
      });
    });

    it('returns { ok: false } on malformed JSON or empty output — never fail', () => {
      expect(parseJudgeVerdict('').ok).toBe(false);
      expect(parseJudgeVerdict('I think it passed!').ok).toBe(false);
      expect(parseJudgeVerdict('{"passed": true,').ok).toBe(false);
    });

    it('returns { ok: false } on Zod schema violations', () => {
      expect(parseJudgeVerdict('{"passed": "true", "reason": "ok"}').ok).toBe(false);
      expect(parseJudgeVerdict('{"passed": true}').ok).toBe(false);
      expect(parseJudgeVerdict('{"reason": "missing passed"}').ok).toBe(false);
      expect(parseJudgeVerdict('{"passed": true, "reason": 123}').ok).toBe(false);
      expect(parseJudgeVerdict('[true, "ok"]').ok).toBe(false);
    });
  });

  describe('buildJudgePrompt (F3 order-swap)', () => {
    it('places Input -> Actual Output -> Evaluation Criteria by default', () => {
      const { systemPrompt, userPrompt } = buildJudgePrompt({
        inputText: '2 kg onions',
        actualOutput: '{"item":"onions","qty":2}',
        expectedCriteria: 'Must include onions with 2 kg',
      });

      expect(systemPrompt).toContain('"passed"');
      expect(systemPrompt).toContain('"reason"');

      const inputIdx = userPrompt.indexOf('## Input');
      const outputIdx = userPrompt.indexOf('## Actual Output');
      const criteriaIdx = userPrompt.indexOf('## Evaluation Criteria');
      expect(inputIdx).toBeGreaterThanOrEqual(0);
      expect(outputIdx).toBeGreaterThan(inputIdx);
      expect(criteriaIdx).toBeGreaterThan(outputIdx);
    });

    it('places Evaluation Criteria BEFORE Actual Output when criteriaFirst is true', () => {
      const { userPrompt } = buildJudgePrompt({
        inputText: '2 kg onions',
        actualOutput: '{"item":"onions","qty":2}',
        expectedCriteria: 'Must include onions with 2 kg',
        criteriaFirst: true,
      });

      const inputIdx = userPrompt.indexOf('## Input');
      const criteriaIdx = userPrompt.indexOf('## Evaluation Criteria');
      const outputIdx = userPrompt.indexOf('## Actual Output');
      expect(inputIdx).toBeGreaterThanOrEqual(0);
      expect(criteriaIdx).toBeGreaterThan(inputIdx);
      expect(outputIdx).toBeGreaterThan(criteriaIdx);
    });
  });

  describe('evaluateWithJudge', () => {
    it('isolates judge provider throws as error with null judge metadata', async () => {
      const throwingJudge = makeProvider(() => {
        throw new Error('429 rate limit');
      });

      const res = await evaluateWithJudge({
        inputText: 'in',
        actualOutput: 'out',
        expectedCriteria: 'crit',
        judgeProvider: throwingJudge,
      });

      expect(res.status).toBe('error');
      expect(res.reason).toBeNull();
      expect(res.errorMessage).toContain('429 rate limit');
      expect(res.judgeModel).toBeNull();
      expect(res.tokensIn).toBeNull();
      expect(res.tokensOut).toBeNull();
      expect(typeof res.durationMs).toBe('number');
    });

    it('isolates malformed judge JSON as error while preserving judge response usage/model', async () => {
      const junkJudge = makeProvider(() => ({
        text: 'Sorry, cannot decide right now.',
        model: 'judge-v1',
        tokensIn: 45,
        tokensOut: 12,
        durationMs: 210,
      }));

      const res = await evaluateWithJudge({
        inputText: 'in',
        actualOutput: 'out',
        expectedCriteria: 'crit',
        judgeProvider: junkJudge,
      });

      expect(res.status).toBe('error');
      expect(res.reason).toBeNull();
      expect(res.errorMessage).toContain('malformed JSON');
      expect(res.judgeModel).toBe('judge-v1');
      expect(res.tokensIn).toBe(45);
      expect(res.tokensOut).toBe(12);
      expect(res.durationMs).toBe(210);
    });

    it('passes criteriaFirst order to judgeProvider', async () => {
      let seenPrompt = '';
      const judge = makeProvider((params) => {
        seenPrompt = params.userPrompt;
        return {
          text: '{"passed": true, "reason": "Matches"}',
          model: 'judge-v1',
          tokensIn: 10,
          tokensOut: 5,
          durationMs: 50,
        };
      });

      const res = await evaluateWithJudge({
        inputText: 'in',
        actualOutput: 'out',
        expectedCriteria: 'crit',
        judgeProvider: judge,
        criteriaFirst: true,
      });

      expect(res.status).toBe('pass');
      expect(seenPrompt.indexOf('## Evaluation Criteria')).toBeLessThan(
        seenPrompt.indexOf('## Actual Output')
      );
    });
  });

  it('accepts Ollama latest as the resolved tag for an untagged model', async () => {
    const model = { provider: 'ollama' as const, model: 'llama3.2' };
    const answer = { model: 'llama3.2:latest', tokensIn: null, tokensOut: null, durationMs: 1 };
    const result = await runEvaluation({
      versionId: 'v1',
      bundle: wrapTextAsBundle('{{input}}'),
      testCases: [{ id: 'c1', name: 'case', inputText: 'input', expectedCriteria: 'valid' }],
      runsPerCase: 1,
      models: { exec: model, judge: model },
      execProvider: makeProvider(() => ({ ...answer, text: 'output' })),
      judgeProvider: makeProvider(() => ({ ...answer, text: '{"passed":true,"reason":"ok"}' })),
    });
    expect(result.passedCount).toBe(1);
    expect(result.attempts[0]?.judgeModel).toBe('ollama/llama3.2:latest');
  });

  describe('runEvaluation & summarizeAttempts (F0, F1, F6)', () => {
    const cases = [
      { id: 'c1', name: 'Case One', inputText: 'input 1', expectedCriteria: 'crit 1' },
      { id: 'c2', name: 'Case Two', inputText: 'input 2', expectedCriteria: 'crit 2' },
    ];

    it('runs N=5 repeats per case with separate exec and judge models and computes exact rates', async () => {
      const execProvider = makeProvider((params, idx) => ({
        text: `output-${idx} for ${params.userPrompt}`,
        model: 'exec-llama-70b',
        tokensIn: 100,
        tokensOut: 40,
        durationMs: 300,
      }));

      let judgeCalls = 0;
      const judgeProvider = makeProvider((params) => {
        judgeCalls += 1;
        const isCase1 = params.userPrompt.includes('input 1');
        const passed = isCase1 ? judgeCalls <= 4 : judgeCalls <= 7;
        return {
          text: JSON.stringify({ passed, reason: passed ? 'ok' : 'bad' }),
          model: 'judge-gpt-4o-mini',
          tokensIn: 50,
          tokensOut: 15,
          durationMs: 120,
        };
      });

      const progressEvents: Array<{ completed: number; total: number }> = [];

      const summary = await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('Process: {{input}}'),
        testCases: cases,
        concurrency: 1,
        execProvider,
        judgeProvider,
        onAttempt: (_attempt, completed, total) => {
          progressEvents.push({ completed, total });
        },
      });

      expect(summary.runsPerCase).toBe(5);
      expect(summary.totalCases).toBe(2);
      expect(summary.totalAttempts).toBe(10);
      expect(summary.passedCount).toBe(6);
      expect(summary.failedCount).toBe(4);
      expect(summary.errorCount).toBe(0);
      expect(summary.passRate).toBeCloseTo(0.6);
      expect(summary.errorRate).toBe(0);
      expect(summary.unreliable).toBe(false);

      expect(summary.cases[0].passed).toBe(4);
      expect(summary.cases[0].failed).toBe(1);
      expect(summary.cases[0].passRate).toBeCloseTo(0.8);
      expect(summary.cases[0].attempts.map((a) => a.runNumber)).toEqual([1, 2, 3, 4, 5]);

      expect(summary.cases[1].passed).toBe(2);
      expect(summary.cases[1].failed).toBe(3);
      expect(summary.cases[1].passRate).toBeCloseTo(0.4);

      expect(summary.attempts[0].execModel).toBe('exec-llama-70b');
      expect(summary.attempts[0].judgeModel).toBe('judge-gpt-4o-mini');

      expect(summary.totalTokensIn).toBe(1500);
      expect(summary.totalTokensOut).toBe(550);
      expect(summary.totalDurationMs).toBe(4200);

      expect(progressEvents).toHaveLength(10);
      expect(progressEvents[9]).toEqual({ completed: 10, total: 10 });
    });

    it('defaults judgeProvider to execProvider when omitted', async () => {
      const sharedProvider = makeProvider((params) => {
        const isJudge = params.systemPrompt?.includes('evaluation judge');
        return {
          text: isJudge ? '{"passed": true, "reason": "ok"}' : 'model output',
          model: 'shared-model',
          tokensIn: 10,
          tokensOut: 5,
          durationMs: 25,
        };
      });

      const summary = await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('{{input}}'),
        testCases: [cases[0]],
        runsPerCase: 2,
        execProvider: sharedProvider,
      });

      expect(summary.totalAttempts).toBe(2);
      expect(summary.passedCount).toBe(2);
      expect(summary.attempts[0].execModel).toBe('shared-model');
      expect(summary.attempts[0].judgeModel).toBe('shared-model');
    });

    it('isolates execution provider errors without calling judgeProvider', async () => {
      let judgeCalled = false;
      const execProvider = makeProvider((_, idx) => {
        if (idx === 0) throw new Error('upstream 502');
        return {
          text: 'ok',
          model: 'exec-1',
          tokensIn: 10,
          tokensOut: 5,
          durationMs: 20,
        };
      });
      const judgeProvider = makeProvider(() => {
        judgeCalled = true;
        return {
          text: '{"passed": true, "reason": "good"}',
          model: 'judge-1',
          tokensIn: 5,
          tokensOut: 3,
          durationMs: 10,
        };
      });

      const summary = await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('{{input}}'),
        testCases: [cases[0]],
        runsPerCase: 2,
        concurrency: 1,
        execProvider,
        judgeProvider,
      });

      expect(judgeCalled).toBe(true);
      expect(summary.attempts[0]).toMatchObject({
        status: 'error',
        actualOutput: null,
        judgeReason: null,
        errorMessage: 'upstream 502',
        execModel: null,
        judgeModel: null,
        execTokensIn: null,
        execTokensOut: null,
        judgeTokensIn: null,
        judgeTokensOut: null,
        judgeDurationMs: null,
      });
      expect(summary.attempts[1].status).toBe('pass');
      expect(summary.passRate).toBe(1);
      expect(summary.errorCount).toBe(1);
      expect(summary.errorRate).toBe(0.5);
      expect(summary.unreliable).toBe(true);
    });

    it('excludes errors from passRate and flags unreliable only when errorRate > 10%', () => {
      const makeAttempt = (idx: number, status: 'pass' | 'fail' | 'error'): NewAttemptInput => ({
        versionId: 'v1',
        testCaseId: 'c1',
        runNumber: idx,
        status,
        actualOutput: status === 'error' ? null : 'out',
        judgeReason: status === 'error' ? null : 'reason',
        errorMessage: status === 'error' ? 'boom' : null,
        execModel: 'm',
        judgeModel: 'j',
        execTokensIn: null,
        execTokensOut: null,
        judgeTokensIn: null,
        judgeTokensOut: null,
        execDurationMs: null,
        judgeDurationMs: null,
      });

      const tenPercent = [
        makeAttempt(1, 'error'),
        makeAttempt(2, 'pass'),
        makeAttempt(3, 'pass'),
        makeAttempt(4, 'pass'),
        makeAttempt(5, 'pass'),
        makeAttempt(6, 'pass'),
        makeAttempt(7, 'pass'),
        makeAttempt(8, 'fail'),
        makeAttempt(9, 'fail'),
        makeAttempt(10, 'fail'),
      ];
      const summary10 = summarizeAttempts('v1', [cases[0]], tenPercent, 10);
      expect(summary10.errorRate).toBeCloseTo(0.1);
      expect(summary10.unreliable).toBe(false);
      expect(summary10.passRate).toBeCloseTo(6 / 9);

      const twentyPercent = [makeAttempt(1, 'error'), makeAttempt(2, 'error'), ...tenPercent.slice(2)];
      const summary20 = summarizeAttempts('v1', [cases[0]], twentyPercent, 10);
      expect(summary20.errorRate).toBeCloseTo(0.2);
      expect(summary20.unreliable).toBe(true);

      const allErrors = [makeAttempt(1, 'error'), makeAttempt(2, 'error')];
      const summaryAllErr = summarizeAttempts('v1', [cases[0]], allErrors, 2);
      expect(summaryAllErr.passRate).toBeNull();
      expect(summaryAllErr.unreliable).toBe(true);
    });

    it('preserves null when providers omit tokens or duration (F6)', async () => {
      const execProvider = makeProvider(() => ({
        text: 'output',
        model: 'ollama-local',
        tokensIn: null,
        tokensOut: null,
        durationMs: null,
      }));
      const judgeProvider = makeProvider(() => ({
        text: '{"passed": true, "reason": "ok"}',
        model: 'ollama-local',
        tokensIn: null,
        tokensOut: null,
        durationMs: null,
      }));

      const summary = await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('{{input}}'),
        testCases: [cases[0]],
        runsPerCase: 2,
        execProvider,
        judgeProvider,
      });

      expect(summary.totalTokensIn).toBeNull();
      expect(summary.totalTokensOut).toBeNull();
      expect(summary.totalDurationMs).toBeNull();
      expect(
        formatCostDuration({
          tokensIn: summary.totalTokensIn,
          tokensOut: summary.totalTokensOut,
          durationMs: summary.totalDurationMs,
        })
      ).toBe('tokens: unknown · duration: unknown');
    });

    it('respects bounded concurrency', async () => {
      let active = 0;
      let maxActive = 0;

      const execProvider = makeProvider(async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 15));
        active -= 1;
        return {
          text: 'ok',
          model: 'm',
          tokensIn: 1,
          tokensOut: 1,
          durationMs: 15,
        };
      });
      const judgeProvider = makeProvider(() => ({
        text: '{"passed": true, "reason": "ok"}',
        model: 'j',
        tokensIn: 1,
        tokensOut: 1,
        durationMs: 1,
      }));

      await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('{{input}}'),
        testCases: cases,
        runsPerCase: 4,
        concurrency: 2,
        execProvider,
        judgeProvider,
      });

      expect(maxActive).toBeLessThanOrEqual(2);
      expect(maxActive).toBeGreaterThanOrEqual(1);
    });

    it('aborts cleanly via AbortSignal', async () => {
      const controller = new AbortController();
      const execProvider = makeProvider(async () => {
        controller.abort();
        return {
          text: 'ok',
          model: 'm',
          tokensIn: 1,
          tokensOut: 1,
          durationMs: 1,
        };
      });

      await expect(
        runEvaluation({
          versionId: 'v1',
          bundle: wrapTextAsBundle('{{input}}'),
          testCases: cases,
          runsPerCase: 3,
          concurrency: 1,
          execProvider,
          signal: controller.signal,
        })
      ).rejects.toThrow(/abort/i);
    });
  });

  describe('F6 helpers', () => {
    it('sumNullable returns null when empty or all nulls, otherwise sums numbers', () => {
      expect(sumNullable([])).toBeNull();
      expect(sumNullable([null, undefined, null])).toBeNull();
      expect(sumNullable([0, null])).toBe(0);
      expect(sumNullable([12, null, 8, undefined, 5])).toBe(25);
    });

    it('formatCostDuration formats known and unknown values honestly', () => {
      expect(
        formatCostDuration({ tokensIn: 120, tokensOut: 45, durationMs: 850 })
      ).toBe('tokens: 120 in / 45 out · duration: 850ms');

      expect(
        formatCostDuration({ tokensIn: 120, tokensOut: null, durationMs: 2500 })
      ).toBe('tokens: 120 in / unknown out · duration: 2.50s');

      expect(
        formatCostDuration({ tokensIn: null, tokensOut: null, durationMs: null })
      ).toBe('tokens: unknown · duration: unknown');
    });

    it('summarizeAttemptCosts aggregates execution and judge tokens/duration', () => {
      const costs = summarizeAttemptCosts([
        {
          execTokensIn: 10,
          execTokensOut: 5,
          judgeTokensIn: 20,
          judgeTokensOut: 4,
          execDurationMs: 100,
          judgeDurationMs: 50,
        },
        {
          execTokensIn: null,
          execTokensOut: null,
          judgeTokensIn: 15,
          judgeTokensOut: 3,
          execDurationMs: 80,
          judgeDurationMs: null,
        },
      ]);
      expect(costs).toEqual({
        tokensIn: 45, tokensOut: 12, durationMs: 230,
        tokensInPartial: true, tokensOutPartial: true,
      });
      expect(
        summarizeAttemptCosts([
          {
            execTokensIn: null,
            execTokensOut: null,
            judgeTokensIn: null,
            judgeTokensOut: null,
            execDurationMs: null,
            judgeDurationMs: null,
          },
        ])
      ).toEqual({
        tokensIn: null, tokensOut: null, durationMs: null,
        tokensInPartial: false, tokensOutPartial: false,
      });
    });

    it('planAttemptBackfill computes needed runs and non-colliding runNumberOffsets', async () => {
      const cases = [
        { id: 'c1', name: 'case-1', inputText: 'a', expectedCriteria: 'x' },
        { id: 'c2', name: 'case-2', inputText: 'b', expectedCriteria: 'y' },
        { id: 'c3', name: 'case-3', inputText: 'c', expectedCriteria: 'z' },
      ];
      const existing = [
        { testCaseId: 'c1', runNumber: 1 },
        { testCaseId: 'c1', runNumber: 2 },
        { testCaseId: 'c1', runNumber: 3 },
        { testCaseId: 'c1', runNumber: 4 },
        { testCaseId: 'c1', runNumber: 5 },
        { testCaseId: 'c2', runNumber: 1 },
        { testCaseId: 'c2', runNumber: 2 },
      ];

      const backfill = planAttemptBackfill(existing, cases, 5, false);
      expect(backfill.totalRuns).toBe(8);
      expect(backfill.groups).toEqual([
        { neededRuns: 3, testCases: [cases[1]] },
        { neededRuns: 5, testCases: [cases[2]] },
      ]);
      expect(backfill.runNumberOffsets.get('c1')).toBe(5);
      expect(backfill.runNumberOffsets.get('c2')).toBe(2);
      expect(backfill.runNumberOffsets.get('c3')).toBeUndefined();

      const freshPlan = planAttemptBackfill(existing, cases, 5, true);
      expect(freshPlan.totalRuns).toBe(15);
      expect(freshPlan.groups).toEqual([{ neededRuns: 5, testCases: cases }]);
      expect(freshPlan.runNumberOffsets.get('c1')).toBe(5);
      expect(freshPlan.runNumberOffsets.get('c2')).toBe(2);

      const provider = makeProvider(() => ({
        text: JSON.stringify({ passed: true, reason: 'ok' }),
        model: 'm',
        tokensIn: 1,
        tokensOut: 1,
        durationMs: 1,
      }));
      const summary = await runEvaluation({
        versionId: 'v1',
        bundle: wrapTextAsBundle('{{input}}'),
        testCases: [cases[1]],
        runsPerCase: 3,
        runNumberOffsets: backfill.runNumberOffsets,
        execProvider: provider,
      });
      expect(summary.attempts.map((a) => a.runNumber)).toEqual([3, 4, 5]);
    });

    it('executeAttemptBackfill reuses prior valid attempts and appends only needed runs', async () => {
      const testCases = [
        { id: 'c1', name: 'case-1', inputText: 'a', expectedCriteria: 'x' },
        { id: 'c2', name: 'case-2', inputText: 'b', expectedCriteria: 'y' },
      ];
      const reusable: NewAttemptInput[] = [
        {
          versionId: 'v1',
          testCaseId: 'c1',
          runNumber: 1,
          status: 'pass',
          actualOutput: 'cached',
          judgeReason: 'ok',
          errorMessage: null,
          execModel: 'groq/openai/gpt-oss-20b',
          judgeModel: 'groq/openai/gpt-oss-20b',
          execTokensIn: 10,
          execTokensOut: 5,
          judgeTokensIn: 5,
          judgeTokensOut: 2,
          execDurationMs: 10,
          judgeDurationMs: 10,
        },
      ];
      const plan = planAttemptBackfill(reusable, testCases, 2, false);
      expect(plan.totalRuns).toBe(3);

      const saved: NewAttemptInput[] = [];
      const execProvider = makeProvider(() => ({
        text: 'fresh',
        model: 'openai/gpt-oss-20b',
        tokensIn: 10,
        tokensOut: 5,
        durationMs: 10,
      }));
      const judgeProvider = makeProvider(() => ({
        text: '{"passed": true, "reason": "ok"}',
        model: 'openai/gpt-oss-20b',
        tokensIn: 5,
        tokensOut: 2,
        durationMs: 10,
      }));

      const result = await executeAttemptBackfill(
        plan,
        {
          versionId: 'v1',
          bundle: wrapTextAsBundle('{{input}}'),
          execProvider,
          judgeProvider,
        },
        async (attempt) => {
          saved.push(attempt);
          return attempt;
        }
      );

      expect(saved).toHaveLength(3);
      expect(result.attempts).toHaveLength(4);
      expect(result.remainingRuns).toBe(0);
      expect(result.quotaError).toBeUndefined();
    });
  });
});
