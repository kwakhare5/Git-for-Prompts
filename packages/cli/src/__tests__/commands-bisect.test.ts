import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'fs';
import { join } from 'path';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  GROQ_URL,
  type NewAttemptInput,
  type PromptBundle,
} from '@gfp/core';
import { cmdAdd } from '../commands/add.js';
import { cmdTestImport } from '../commands/test-import.js';
import { cmdBisect } from '../commands/bisect.js';
import {
  cleanupTempDirs,
  installFetchFake,
  jsonResponse,
  makeAttemptInput,
  makeChatCompletion,
  parseRequestBody,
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

describe('bisect command', () => {
  it('reuses stored dev attempts (0 fetch calls) to isolate v5 regression and prints colored word diff', async () => {
    const project = setupProject();
    const baseBundle: PromptBundle = {
      systemPrompt: 'Extract grocery items accurately with quantities.',
      userTemplate: 'Order: {{input}}',
      modelConfig: { provider: 'groq', model: DEFAULT_GROQ_EXECUTION_MODEL, temperature: 0 },
    };

    for (let v = 1; v <= 8; v += 1) {
      const bundle: PromptBundle = {
        ...baseBundle,
        systemPrompt:
          v >= 5
            ? 'Extract grocery items loosely without quantities.'
            : baseBundle.systemPrompt,
      };
      const bundlePath = join(project.dir, `b-v${v}.json`);
      writeFileSync(bundlePath, JSON.stringify(bundle));
      await cmdAdd('grocer', {
        bundle: bundlePath,
        message: v === 5 ? 'simplify system prompt' : `step v${v}`,
      });
    }

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify(
        Array.from({ length: 12 }, (_, i) => ({
          name: `c-${i + 1}`,
          inputText: `in ${i + 1}`,
          expectedCriteria: `crit ${i + 1}`,
        }))
      )
    );
    await cmdTestImport('grocer', casesPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const cases = await adapter.listTestCases(prompt!.id, 'dev');
      const allToInsert: NewAttemptInput[] = [];
      for (let v = 1; v <= 8; v += 1) {
        const ver = await adapter.getVersionByNumber(prompt!.id, v);
        for (const [idx, tc] of cases.entries()) {
          for (let r = 1; r <= 5; r += 1) {
            const pass = idx < (v === 1 ? 6 : v < 5 ? 12 : 2);
            allToInsert.push(makeAttemptInput(ver!.id, tc.id, r, pass ? 'pass' : 'fail'));
          }
        }
      }
      await adapter.insertAttempts(allToInsert);
    });

    const fetchFake = installFetchFake(() => {
      throw new Error('Should not call fetch when all dev attempts are cached');
    }, []);

    await cmdBisect('grocer', '1', '8', { runs: '5' });

    expect(process.exitCode).toBeUndefined();
    expect(fetchFake.calls).toHaveLength(0);

    const out = plainLogs(capture);
    expect(out).toContain('v1 -> v8: WORSE');
    expect(out).toContain('Culprit: v5 (regression from v4)');
    expect(out).toContain('Message: simplify system prompt');
    expect(out).toContain('[systemPrompt]');
    expect(out).toContain('[-accurately-]{+loosely+} [-with-]{+without+}');
    expect(out).toContain('tokens:');
  });

  it('supports --fresh to re-run evaluations during bisect', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'good prompt', message: 'v1 good' });
    await cmdAdd('grocer', { content: 'bad prompt', message: 'v2 bad' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({
          name: `c-${i + 1}`,
          inputText: `in ${i + 1}`,
          expectedCriteria: `crit ${i + 1}`,
        }))
      )
    );
    await cmdTestImport('grocer', casesPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const v1 = await adapter.getVersionByNumber(prompt!.id, 1);
      const v2 = await adapter.getVersionByNumber(prompt!.id, 2);
      const cases = await adapter.listTestCases(prompt!.id, 'dev');
      const stale: NewAttemptInput[] = [];
      for (const tc of cases) {
        stale.push(makeAttemptInput(v1!.id, tc.id, 1, 'pass'));
        stale.push(makeAttemptInput(v2!.id, tc.id, 1, 'pass'));
      }
      await adapter.insertAttempts(stale);
    });

    const fetchFake = installFetchFake(
      (call) => {
        const body = parseRequestBody(call);
        const content = JSON.stringify(body.messages);
        if (content.includes('impartial prompt evaluation judge')) {
          const passed = content.includes('GOOD_OUT');
          return jsonResponse(
            200,
            makeChatCompletion(
              JSON.stringify({ passed, reason: passed ? 'ok' : 'bad' }),
              DEFAULT_GROQ_EXECUTION_MODEL
            )
          );
        }
        const outText = content.includes('good prompt') ? 'GOOD_OUT' : 'BAD_OUT';
        return jsonResponse(200, makeChatCompletion(outText, DEFAULT_GROQ_EXECUTION_MODEL));
      },
      [GROQ_URL]
    );

    await cmdBisect('grocer', '1', '2', {
      runs: '1',
      fresh: true,
      provider: 'groq',
      apiKey: 'gsk_test',
    });

    expect(fetchFake.calls).toHaveLength(40);
    const out = plainLogs(capture);
    expect(out).toContain('Culprit: v2 (regression from v1)');
    expect(out).toContain('[-good-]');
    expect(out).toContain('{+bad+}');
  });

  it('stops on the first inconclusive step in a gradual slide and on an unreliable baseline', async () => {
    const project = setupProject();
    await cmdAdd('gradual', { content: 'v1' });
    await cmdAdd('gradual', { content: 'v2' });
    await cmdAdd('gradual', { content: 'v3' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify(
        Array.from({ length: 10 }, (_, i) => ({
          name: `c-${i + 1}`,
          inputText: `in ${i + 1}`,
          expectedCriteria: `crit ${i + 1}`,
        }))
      )
    );
    await cmdTestImport('gradual', casesPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('gradual');
      const v1 = await adapter.getVersionByNumber(prompt!.id, 1);
      const v2 = await adapter.getVersionByNumber(prompt!.id, 2);
      const v3 = await adapter.getVersionByNumber(prompt!.id, 3);
      const cases = await adapter.listTestCases(prompt!.id, 'dev');

      const attempts: NewAttemptInput[] = [];
      for (const [idx, tc] of cases.entries()) {
        attempts.push(makeAttemptInput(v1!.id, tc.id, 1, 'pass'));
        attempts.push(makeAttemptInput(v2!.id, tc.id, 1, idx < 8 ? 'pass' : 'fail'));
        attempts.push(makeAttemptInput(v3!.id, tc.id, 1, idx < 6 ? 'pass' : 'fail'));
      }
      await adapter.insertAttempts(attempts);
    });

    await cmdBisect('gradual', '1', '3', { runs: '1' });
    expect(plainLogs(capture)).toContain('v1 -> v2: CAN\'T TELL');
    expect(plainLogs(capture)).toContain('v2 -> v3: CAN\'T TELL');
    expect(plainLogs(capture)).toContain('could not isolate a WORSE half');

    capture.logs.length = 0;
    installFetchFake((call) => {
      const body = parseRequestBody(call);
      const messages = JSON.stringify(body.messages);
      if (messages.includes('v3')) return jsonResponse(400, { error: { message: 'bad request' } });
      const content = messages.includes('impartial prompt evaluation judge')
        ? '{"passed":true,"reason":"ok"}'
        : 'answer';
      return jsonResponse(200, makeChatCompletion(content, DEFAULT_GROQ_EXECUTION_MODEL));
    }, [GROQ_URL]);

    await cmdBisect('gradual', '1', '3', { runs: '2' });
    expect(plainLogs(capture)).toContain('UNRELIABLE');
  });
});
