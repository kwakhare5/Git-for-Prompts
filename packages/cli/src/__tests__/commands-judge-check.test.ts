import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { DEFAULT_OPENROUTER_EVALUATION_MODEL, OPENROUTER_URL } from '@gfp/core';
import { cmdAdd } from '../commands/add.js';
import { cmdTestImport } from '../commands/test-import.js';
import { cmdLabel } from '../commands/label.js';
import { cmdJudgeCheck } from '../commands/judge-check.js';
import {
  cleanupTempDirs,
  installFetchFake,
  jsonResponse,
  makeAttemptInput,
  makeChatCompletion,
  parseRequestBody,
  plainErrors,
  plainLogs,
  setupEvalProject,
  withAdapter,
  type ConsoleCapture,
} from './cli-test-helpers.js';

const tempDirs: string[] = [];
let capture: ConsoleCapture;

function setupProject(prefix?: string) {
  const ctx = setupEvalProject(tempDirs, prefix);
  capture = ctx.capture;
  return ctx.project;
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => {
    throw new Error('Unexpected provider request in CLI test');
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  process.exitCode = undefined;
});

afterAll(() => {
  cleanupTempDirs(tempDirs);
});

describe('label and judge-check commands', () => {
  it('labels outputs blind (p/f/s/q) and resumes cleanly', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([
        { name: 'c1', inputText: 'in-1', expectedCriteria: 'crit-1' },
        { name: 'c2', inputText: 'in-2', expectedCriteria: 'crit-2' },
        { name: 'c3', inputText: 'in-3', expectedCriteria: 'crit-3' },
      ])
    );
    await cmdTestImport('grocer', casesPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const v1 = await adapter.getVersionByNumber(prompt!.id, 1);
      const cases = await adapter.listTestCases(prompt!.id);
      await adapter.insertAttempts([
        makeAttemptInput(v1!.id, cases[0].id, 1, 'pass', { actualOutput: 'out-1' }),
        makeAttemptInput(v1!.id, cases[1].id, 1, 'fail', { actualOutput: 'out-2' }),
        makeAttemptInput(v1!.id, cases[2].id, 1, 'pass', { actualOutput: 'out-3' }),
        makeAttemptInput(v1!.id, cases[2].id, 2, 'error', { actualOutput: null }),
      ]);
    });

    const answers1 = ['p', 's', 'q'];
    await cmdLabel('grocer', '1', {
      promptLine: async () => {
        const shown = plainLogs(capture);
        expect(shown).not.toMatch(/judge verdict|judge reason|reason-(pass|fail)/i);
        return answers1.shift() ?? 'q';
      },
    });

    let out = plainLogs(capture);
    expect(out).toContain('[0 / 3 labeled]');
    expect(out).toContain('Input:    in-1');
    expect(out).toContain('Criteria: crit-1');
    expect(out).toContain('Output:   out-1');
    expect(out).toContain('Paused labeling (1 saved this session, 1 / 3 labeled)');

    capture.logs.length = 0;
    const answers2 = ['f', 'p'];
    await cmdLabel('grocer', undefined, {
      promptLine: async () => answers2.shift() ?? 'q',
    });

    out = plainLogs(capture);
    expect(out).toContain('1 / 3 already labeled, 2 remaining');
    expect(out).toContain('Finished labeling (2 saved this session, 3 / 3 labeled)');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const labels = await adapter.listHumanLabelsForPrompt(prompt!.id);
      expect(labels).toHaveLength(3);
      const byOutput = new Map(labels.map((l) => [l.attempt.actualOutput, l.label]));
      expect(byOutput.get('out-1')).toBe('pass');
      expect(byOutput.get('out-2')).toBe('fail');
      expect(byOutput.get('out-3')).toBe('pass');
    });
  });

  it('reports each calibration denominator and excludes judge errors', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([
        { name: 'c1', inputText: 'in-1', expectedCriteria: 'crit-1' },
        { name: 'c2', inputText: 'in-2', expectedCriteria: 'crit-2' },
        { name: 'c3', inputText: 'in-3', expectedCriteria: 'crit-3' },
        { name: 'c4', inputText: 'in-4', expectedCriteria: 'crit-4' },
      ])
    );
    await cmdTestImport('grocer', casesPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const v1 = await adapter.getVersionByNumber(prompt!.id, 1);
      const cases = await adapter.listTestCases(prompt!.id);
      const inserted = await adapter.insertAttempts([
        makeAttemptInput(v1!.id, cases[0].id, 1, 'pass', { actualOutput: 'out-1' }),
        makeAttemptInput(v1!.id, cases[1].id, 1, 'pass', { actualOutput: 'out-2' }),
        makeAttemptInput(v1!.id, cases[2].id, 1, 'fail', { actualOutput: 'out-3' }),
        makeAttemptInput(v1!.id, cases[3].id, 1, 'fail', { actualOutput: 'out-4' }),
      ]);
      await adapter.upsertHumanLabel(inserted[0].id, 'pass');
      await adapter.upsertHumanLabel(inserted[1].id, 'pass');
      await adapter.upsertHumanLabel(inserted[2].id, 'fail');
      await adapter.upsertHumanLabel(inserted[3].id, 'fail');
    });

    const fetchFake = installFetchFake(
      (call) => {
        const body = parseRequestBody(call);
        const userMsg = String((body.messages as Array<{ content: string }>).at(-1)?.content ?? '');
        const isOrderSwap =
          userMsg.indexOf('## Evaluation Criteria') < userMsg.indexOf('## Actual Output');
        const isOut1 = userMsg.includes('out-1');
        if (
          userMsg.includes('out-4') ||
          (isOrderSwap && userMsg.includes('out-2'))
        ) {
          return jsonResponse(400, { error: { message: 'Fixture judge error' } });
        }
        const isPassCase = userMsg.includes('out-1') || userMsg.includes('out-2');
        const passed = isOrderSwap && isOut1 ? !isPassCase : isPassCase;

        return jsonResponse(
          200,
          makeChatCompletion(
            JSON.stringify({ passed, reason: 'checked' }),
            DEFAULT_OPENROUTER_EVALUATION_MODEL,
            isOrderSwap && isOut1 ? { prompt_tokens: 15 } : { prompt_tokens: 15, completion_tokens: 5 }
          )
        );
      },
      [OPENROUTER_URL]
    );

    await cmdJudgeCheck('grocer', {
      judgeProvider: 'openrouter',
      judgeModel: DEFAULT_OPENROUTER_EVALUATION_MODEL,
      judgeApiKey: 'or_key',
    });

    expect(process.exitCode).toBeUndefined();
    expect(fetchFake.calls).toHaveLength(8);

    const out = plainLogs(capture);
    expect(out).toContain('Only 4 labeled attempt(s)');
    expect(out).toContain('Raw agreement:       100.0%');
    expect(out).toContain("Cohen's Kappa:       1.000 (very good)");
    expect(out).toContain('Agreement sample:    3 valid pairs · 1 excluded for judge errors');
    expect(out).toContain('Order-swap flip rate: 50.0% (1/2) · 2 excluded for judge errors');
    expect(out).toMatch(/tokens:.*75.*partial.*20.*partial/i);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const check = await adapter.getLatestJudgeCheck(prompt!.id);
      expect(check).not.toBeNull();
      expect(check!.judgeModel).toBe(`openrouter/${DEFAULT_OPENROUTER_EVALUATION_MODEL}`);
      expect(check!.sampleSize).toBe(3);
      expect(check!.rawAgreement).toBe(1);
      expect(check!.cohensKappa).toBe(1);
      expect(check!.orderSwapFlipRate).toBe(0.5);
    });

    const quotaResponse = installFetchFake(
      () => jsonResponse(429, { error: { message: 'Daily quota reached' } }),
      [OPENROUTER_URL]
    );
    await cmdJudgeCheck('grocer', {
      judgeProvider: 'openrouter',
      judgeModel: DEFAULT_OPENROUTER_EVALUATION_MODEL,
      judgeApiKey: 'or_key',
    });
    expect(quotaResponse.calls).toHaveLength(1);
    expect(plainErrors(capture)).toContain('daily quota exhausted');
    expect(process.exitCode).toBe(1);
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      expect(await adapter.listJudgeChecks(prompt!.id)).toHaveLength(1);
    });
  });
});
