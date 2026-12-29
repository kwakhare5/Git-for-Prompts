import { describe, it, expect } from 'vitest';
import {
  renderPromptForCase,
  parseJudgeVerdict,
  buildJudgePrompt,
  evaluateWithJudge,
  runEvaluation,
  type AIProvider,
  type AIExecuteParams,
  type AIResponse,
} from '../eval.js';
import { wrapTextAsBundle, type PromptBundle } from '../bundle.js';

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

describe('@gfp/core Eval Engine — Rendering & Judge', () => {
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
});
