import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeFileSync } from 'fs';
import { join } from 'path';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  GROQ_URL,
  OPENROUTER_URL,
  type NewAttemptInput,
} from '@gfp/core';
import { loadConfig } from '../config.js';
import { resolveExecAndJudgeProviders } from '../providers.js';
import { cmdAdd } from '../commands/add.js';
import { cmdTestImport } from '../commands/test-import.js';
import { cmdSplit } from '../commands/split.js';
import { cmdRun } from '../commands/run.js';
import { cmdCompare } from '../commands/compare.js';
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

describe('providers', () => {
  it('defaults judge to execution provider/model when no separate judge is set', () => {
    vi.stubEnv('EXECUTION_MODEL', '');
    vi.stubEnv('EVALUATION_MODEL', '');

    const resolved = resolveExecAndJudgeProviders(
      {
        provider: 'groq',
        model: 'custom-exec-model',
        apiKey: 'gsk_exec',
      },
      {}
    );

    expect(resolved.execSpec.providerName).toBe('groq');
    expect(resolved.execSpec.model).toBe('custom-exec-model');
    expect(resolved.execSpec.apiKey).toBe('gsk_exec');
    expect(resolved.judgeSpec.providerName).toBe('groq');
    expect(resolved.judgeSpec.model).toBe('custom-exec-model');
    expect(resolved.judgeSpec.apiKey).toBe('gsk_exec');
  });

  it('respects separate judge flags, env vars, and config defaults', () => {
    vi.stubEnv('EXECUTION_MODEL', 'env-exec-model');
    vi.stubEnv('EVALUATION_MODEL', 'env-judge-model');

    const resolvedFromEnvAndConfig = resolveExecAndJudgeProviders(
      { apiKey: 'gsk_env', judgeApiKey: 'or_key' },
      {
        defaultProvider: 'groq',
        defaultJudgeProvider: 'openrouter',
      }
    );

    expect(resolvedFromEnvAndConfig.execSpec.providerName).toBe('groq');
    expect(resolvedFromEnvAndConfig.execSpec.model).toBe('env-exec-model');
    expect(resolvedFromEnvAndConfig.judgeSpec.providerName).toBe('openrouter');
    expect(resolvedFromEnvAndConfig.judgeSpec.model).toBe('env-judge-model');
    expect(resolvedFromEnvAndConfig.judgeSpec.apiKey).toBe('or_key');

    vi.stubEnv('EXECUTION_MODEL', '');
    vi.stubEnv('EVALUATION_MODEL', '');
    const resolvedOllama = resolveExecAndJudgeProviders({
      provider: 'ollama',
    });
    expect(resolvedOllama.execSpec.providerName).toBe('ollama');
    expect(resolvedOllama.execSpec.model).toBe('llama3.2');
    expect(resolvedOllama.execSpec.endpoint).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect(resolvedOllama.execSpec.requiresApiKey).toBe(false);

    const project = setupProject();
    writeFileSync(
      join(project.gfpDir, 'config.json'),
      JSON.stringify({
        defaultProvider: 'groq',
        defaultModel: 'cfg-exec',
        defaultJudgeProvider: 'openrouter',
        defaultJudgeModel: 'cfg-judge',
      })
    );
    const resolvedFromDisk = resolveExecAndJudgeProviders({}, loadConfig(project.gfpDir));
    expect(resolvedFromDisk.execSpec.providerName).toBe('groq');
    expect(resolvedFromDisk.execSpec.model).toBe('cfg-exec');
    expect(resolvedFromDisk.judgeSpec.providerName).toBe('openrouter');
    expect(resolvedFromDisk.judgeSpec.model).toBe('cfg-judge');
  });

  it('throws a helpful error for unknown providers', () => {
    expect(() => resolveExecAndJudgeProviders({ provider: 'anthropic' })).toThrow(
      'Unsupported provider "anthropic". Supported providers: groq, openrouter, ollama.'
    );
  });

  it('calls fetch and leaves omitted token usage as null instead of fabricating', async () => {
    installFetchFake(
      (call) => {
        const body = parseRequestBody(call);
        expect(body.model).toBe(DEFAULT_GROQ_EXECUTION_MODEL);
        expect(call.headers.Authorization).toBe('Bearer gsk_test');
        return jsonResponse(200, makeChatCompletion('ok output', DEFAULT_GROQ_EXECUTION_MODEL));
      },
      [GROQ_URL]
    );

    const { execProvider } = resolveExecAndJudgeProviders({
      provider: 'groq',
      apiKey: 'gsk_test',
    });

    const res = await execProvider.generate({
      systemPrompt: 'sys',
      userPrompt: 'hello',
    });

    expect(res.text).toBe('ok output');
    expect(res.model).toBe(DEFAULT_GROQ_EXECUTION_MODEL);
    expect(res.tokensIn).toBeNull();
    expect(res.tokensOut).toBeNull();
    expect(typeof res.durationMs).toBe('number');
  });
});

describe('test-import and split commands', () => {
  it('imports JSON and CSV test cases into the dev split', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'Parse: {{input}}' });

    const jsonPath = join(project.dir, 'cases.json');
    writeFileSync(
      jsonPath,
      JSON.stringify([
        { name: 'onions', inputText: '2 kg onions', expectedCriteria: 'item onions qty 2 kg' },
        { name: 'milk', inputText: '1 litre milk', expectedCriteria: 'item milk qty 1 litre' },
      ])
    );

    const csvPath = join(project.dir, 'cases.csv');
    writeFileSync(
      csvPath,
      'name,input,criteria\napples,"3 red apples","item apples qty 3"\nbread,"1 loaf bread","item bread qty 1"\n'
    );

    await cmdTestImport('grocer', jsonPath);
    await cmdTestImport('grocer', csvPath, { format: 'csv' });

    const out = plainLogs(capture);
    expect(out).toContain('Imported 2 test case(s) into "grocer" (split: dev)');
    expect(out).toContain('split: dev');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const cases = await adapter.listTestCases(prompt!.id);
      expect(cases).toHaveLength(4);
      expect(cases.every((c) => c.split === 'dev')).toBe(true);
      expect(cases.map((c) => c.name)).toEqual(['onions', 'milk', 'apples', 'bread']);
    });
  });

  it('splits 50/50 deterministically, blocks re-split without --force, and keeps post-split additions in dev', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'Parse: {{input}}' });

    const jsonPath = join(project.dir, 'six.json');
    writeFileSync(
      jsonPath,
      JSON.stringify(
        Array.from({ length: 6 }, (_, i) => ({
          name: `case-${i + 1}`,
          inputText: `input ${i + 1}`,
          expectedCriteria: `criteria ${i + 1}`,
        }))
      )
    );
    await cmdTestImport('grocer', jsonPath);

    await cmdSplit('grocer', { seed: '42' });
    expect(process.exitCode).toBeUndefined();
    expect(plainLogs(capture)).toContain('Split 6 test case(s) for "grocer": 3 dev, 3 held-out');

    await cmdSplit('grocer', { seed: '42' });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('already contain held_out assignments');

    process.exitCode = undefined;
    capture.errors.length = 0;

    const extraPath = join(project.dir, 'extra.json');
    writeFileSync(
      extraPath,
      JSON.stringify([{ name: 'late-case', inputText: 'late', expectedCriteria: 'late' }])
    );
    await cmdTestImport('grocer', extraPath);

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const dev = await adapter.listTestCases(prompt!.id, 'dev');
      const heldOut = await adapter.listTestCases(prompt!.id, 'held_out');
      expect(dev).toHaveLength(4);
      expect(heldOut).toHaveLength(3);
      expect(dev.some((c) => c.name === 'late-case')).toBe(true);
    });

    await cmdSplit('grocer', { seed: '99', force: true });
    expect(process.exitCode).toBeUndefined();
    expect(plainLogs(capture)).toContain('Split 7 test case(s) for "grocer": 4 dev, 3 held-out');
  });
});

describe('run command', () => {
  it('runs N repeats with separate exec/judge providers, persists attempts, and reports F6 totals', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'Order: {{input}}' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([
        { name: 'c1', inputText: '2 kg onions', expectedCriteria: 'contains onions' },
        { name: 'c2', inputText: '1 L milk', expectedCriteria: 'contains milk' },
      ])
    );
    await cmdTestImport('grocer', casesPath);

    const fetchFake = installFetchFake(
      (call) => {
        const body = parseRequestBody(call);
        if (call.url === GROQ_URL) {
          expect(call.headers.Authorization).toBe('Bearer gsk_exec');
          expect(body.model).toBe(DEFAULT_GROQ_EXECUTION_MODEL);
          return jsonResponse(
            200,
            makeChatCompletion('parsed item', DEFAULT_GROQ_EXECUTION_MODEL, {
              prompt_tokens: 10,
              completion_tokens: 5,
            })
          );
        }
        expect(call.url).toBe(OPENROUTER_URL);
        expect(call.headers.Authorization).toBe('Bearer or_judge');
        expect(body.model).toBe(DEFAULT_OPENROUTER_EVALUATION_MODEL);
        const userMsg = String((body.messages as Array<{ content: string }>).at(-1)?.content ?? '');
        const passed = userMsg.includes('contains onions');
        return jsonResponse(
          200,
          makeChatCompletion(
            JSON.stringify({ passed, reason: passed ? 'ok' : 'missing milk' }),
            DEFAULT_OPENROUTER_EVALUATION_MODEL,
            { prompt_tokens: 20, completion_tokens: 6 }
          )
        );
      },
      [GROQ_URL, OPENROUTER_URL]
    );

    await cmdRun('grocer', {
      runs: '3',
      provider: 'groq',
      apiKey: 'gsk_exec',
      judgeProvider: 'openrouter',
      judgeApiKey: 'or_judge',
    });

    expect(process.exitCode).toBeUndefined();
    expect(fetchFake.calls).toHaveLength(12);

    const out = plainLogs(capture);
    expect(out).toContain('grocer v1 (dev, 3 run(s)/case)');
    expect(out).toContain('c1: 3/3 passed (100%)');
    expect(out).toContain('c2: 0/3 passed (0%)');
    expect(out).toContain('Pass rate: 50.0% (3/6)');
    expect(out).toContain('tokens: 180 in / 66 out');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const versions = await adapter.listVersions(prompt!.id);
      const attempts = await adapter.listAttempts(versions[0].id);
      expect(attempts).toHaveLength(6);
      expect(attempts.every((a) => a.execModel === `groq/${DEFAULT_GROQ_EXECUTION_MODEL}`)).toBe(true);
      expect(attempts.every((a) => a.judgeModel === `openrouter/${DEFAULT_OPENROUTER_EVALUATION_MODEL}`)).toBe(true);
    });
  });

  it('isolates malformed judge replies as error (F0), excludes from pass rate, sets exitCode=1 when >10% error, and shows unknown for omitted usage', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'Order: {{input}}' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([{ name: 'c1', inputText: '2 kg onions', expectedCriteria: 'contains onions' }])
    );
    await cmdTestImport('grocer', casesPath);

    let judgeCalls = 0;
    installFetchFake(
      (call) => {
        if (call.url === GROQ_URL) {
          return jsonResponse(200, makeChatCompletion('parsed onions', DEFAULT_GROQ_EXECUTION_MODEL));
        }
        judgeCalls += 1;
        if (judgeCalls === 1) {
          return jsonResponse(
            200,
            makeChatCompletion('not valid json at all', DEFAULT_OPENROUTER_EVALUATION_MODEL)
          );
        }
        return jsonResponse(
          200,
          makeChatCompletion(
            JSON.stringify({ passed: true, reason: 'looks good' }),
            DEFAULT_OPENROUTER_EVALUATION_MODEL
          )
        );
      },
      [GROQ_URL, OPENROUTER_URL]
    );

    await cmdRun('grocer', {
      runs: '2',
      provider: 'groq',
      apiKey: 'gsk_exec',
      judgeProvider: 'openrouter',
      judgeApiKey: 'or_judge',
    });

    expect(process.exitCode).toBe(1);
    const out = plainLogs(capture);
    expect(out).toContain('1 of 2 attempts errored');
    expect(out).toContain('UNRELIABLE (>10% errors)');
    expect(out).toContain('Pass rate: 100.0% (1/1)');
    expect(out).toContain('tokens: unknown');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const versions = await adapter.listVersions(prompt!.id);
      const attempts = await adapter.listAttempts(versions[0].id);
      expect(attempts.filter((a) => a.status === 'error')).toHaveLength(1);
      expect(attempts.filter((a) => a.status === 'pass')).toHaveLength(1);
    });
  });

  it('stops at a daily quota response and resumes only the remaining attempts', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1 prompt' });
    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(casesPath, JSON.stringify([{ name: 'c1', inputText: 'in', expectedCriteria: 'crit' }]));
    await cmdTestImport('grocer', casesPath);

    let exhausted = false;
    let execCalls = 0;
    let judgeCalls = 0;
    installFetchFake((call) => {
      const { model } = parseRequestBody(call);
      if (model === 'test-judge') {
        judgeCalls += 1;
        return jsonResponse(200, makeChatCompletion('{"passed":true,"reason":"ok"}', 'test-judge'));
      }
      execCalls += 1;
      if (execCalls === 2) exhausted = true;
      if (exhausted) return jsonResponse(429, { error: { message: 'tokens per day (TPD) exceeded' } });
      return jsonResponse(200, makeChatCompletion('answer', 'test-exec'));
    }, [GROQ_URL]);

    const options = { runs: 3, concurrency: 1, provider: 'groq', model: 'test-exec', judgeModel: 'test-judge' };
    await cmdRun('grocer', options);
    expect([execCalls, judgeCalls]).toEqual([2, 1]);
    expect(plainLogs(capture)).toContain('2 attempt(s) remaining');
    expect(process.exitCode).toBe(1);

    exhausted = false;
    process.exitCode = undefined;
    await cmdRun('grocer', options);
    expect([execCalls, judgeCalls]).toEqual([4, 3]);
    expect(process.exitCode).toBeUndefined();

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = (await adapter.getPromptByName('grocer'))!;
      const version = (await adapter.getVersionByNumber(prompt.id, 1))!;
      const attempts = await adapter.listAttempts(version.id);
      expect(attempts.sort((a, b) => a.runNumber - b.runNumber).map((a) => a.status))
        .toEqual(['pass', 'error', 'pass', 'pass']);
    });
  });

  it('tracks held-out runs and warns when held-out is run more than once (F5)', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'Order: {{input}}' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([
        { name: 'c1', inputText: 'a', expectedCriteria: 'a' },
        { name: 'c2', inputText: 'b', expectedCriteria: 'b' },
      ])
    );
    await cmdTestImport('grocer', casesPath);
    await cmdSplit('grocer', { seed: '1' });

    installFetchFake(
      (call) => {
        if (call.url === GROQ_URL) {
          return jsonResponse(
            200,
            makeChatCompletion('ok', DEFAULT_GROQ_EXECUTION_MODEL, {
              prompt_tokens: 5,
              completion_tokens: 2,
            })
          );
        }
        return jsonResponse(
          200,
          makeChatCompletion(JSON.stringify({ passed: true, reason: 'ok' }), DEFAULT_GROQ_EXECUTION_MODEL)
        );
      },
      [GROQ_URL]
    );

    await cmdRun('grocer', { runs: '1', split: 'held-out', provider: 'groq', apiKey: 'gsk_test' });
    expect(plainLogs(capture)).not.toContain('spoiled');

    await cmdRun('grocer', { runs: '1', split: 'held-out', provider: 'groq', apiKey: 'gsk_test' });
    expect(plainLogs(capture)).toContain('final tests for "grocer" ran 2 times');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      expect(await adapter.listHeldOutRuns(prompt!.id)).toHaveLength(2);
    });
  });
});

describe('compare command', () => {
  it('returns BETTER, WORSE (with exitCode=1), CANT_TELL, and weak-judge warning', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1 prompt' });
    await cmdAdd('grocer', { content: 'v2 prompt' });
    await cmdAdd('grocer', { content: 'v3 prompt' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify(
        Array.from({ length: 12 }, (_, i) => ({
          name: `case-${i + 1}`,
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
      const v3 = await adapter.getVersionByNumber(prompt!.id, 3);
      const cases = await adapter.listTestCases(prompt!.id, 'dev');

      const attemptsV1: NewAttemptInput[] = [];
      const attemptsV2: NewAttemptInput[] = [];
      const attemptsV3: NewAttemptInput[] = [];

      for (const [idx, tc] of cases.entries()) {
        for (let r = 1; r <= 5; r += 1) {
          attemptsV1.push(makeAttemptInput(v1!.id, tc.id, r, 'pass'));
          attemptsV2.push(makeAttemptInput(v2!.id, tc.id, r, idx < 3 ? 'pass' : 'fail'));
          attemptsV3.push(makeAttemptInput(v3!.id, tc.id, r, 'pass'));
        }
      }

      await adapter.insertAttempts([...attemptsV1, ...attemptsV2, ...attemptsV3]);

      await adapter.insertJudgeCheck({
        promptId: prompt!.id,
        judgeModel: `groq/${DEFAULT_GROQ_EXECUTION_MODEL}`,
        sampleSize: 20,
        rawAgreement: 0.6,
        cohensKappa: 0.25,
        orderSwapFlipRate: 0.1,
        tokensIn: 100,
        tokensOut: 50,
        durationMs: 200,
      });
      expect(await adapter.getLatestJudgeCheck(prompt!.id, 'groq/another-judge')).toBeNull();
    });

    await cmdCompare('grocer', '1', '2', { runs: '5' });
    expect(process.exitCode).toBe(1);
    let out = plainLogs(capture);
    expect(out).toContain('Verdict: WORSE');
    expect(out).toContain('Weak judge calibration');
    expect(out).toContain('points, range');

    process.exitCode = undefined;
    capture.logs.length = 0;
    await cmdCompare('grocer', 'v2', 'v1', { runs: '5' });
    expect(process.exitCode).toBeUndefined();
    out = plainLogs(capture);
    expect(out).toContain('Verdict: BETTER');

    capture.logs.length = 0;
    await cmdCompare('grocer', '1', '3', { runs: '5' });
    expect(process.exitCode).toBeUndefined();
    out = plainLogs(capture);
    expect(out).toContain("Verdict: CAN'T TELL");
    expect(out).toContain('0.0 points, range 0.0 to 0.0');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const reports = await adapter.listCompareReports(prompt!.id);
      expect(reports).toHaveLength(3);
      expect(reports.every((r) => r.weakJudgeWarning)).toBe(true);
    });
  });

  it('backfills cached errors and incompatible models while preserving attempt history', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1 prompt' });
    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(casesPath, JSON.stringify([{ name: 'c1', inputText: 'in', expectedCriteria: 'crit' }]));
    await cmdTestImport('grocer', casesPath);

    const config = { execModel: 'groq/test-exec', judgeModel: 'groq/test-judge' };
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = (await adapter.getPromptByName('grocer'))!;
      const version = (await adapter.getVersionByNumber(prompt.id, 1))!;
      const [testCase] = await adapter.listTestCases(prompt.id, 'dev');
      await adapter.insertAttempts([
        makeAttemptInput(version.id, testCase.id, 1, 'fail', config),
        makeAttemptInput(version.id, testCase.id, 2, 'error', config),
        makeAttemptInput(version.id, testCase.id, 3, 'pass', { ...config, execModel: 'ollama/test-exec' }),
        makeAttemptInput(version.id, testCase.id, 4, 'pass', { ...config, judgeModel: null }),
      ]);
    });

    const models: unknown[] = [];
    installFetchFake((call) => {
      const { model } = parseRequestBody(call);
      models.push(model);
      return model === 'test-judge'
        ? jsonResponse(200, makeChatCompletion('{"passed":true,"reason":"ok"}', 'test-judge'))
        : jsonResponse(200, makeChatCompletion('answer', 'test-exec'));
    }, [GROQ_URL]);

    await cmdCompare('grocer', '1', '1', {
      runs: 2, provider: 'groq', model: 'test-exec', judgeModel: 'test-judge',
    });
    expect(models).toEqual(['test-exec', 'test-judge']);
    expect(plainLogs(capture)).toContain('50.0%');
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = (await adapter.getPromptByName('grocer'))!;
      const version = (await adapter.getVersionByNumber(prompt.id, 1))!;
      const attempts = await adapter.listAttempts(version.id);
      expect(attempts.map((a) => a.runNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
      expect(attempts.find((a) => a.runNumber === 2)?.status).toBe('error');
      expect(attempts.find((a) => a.runNumber === 5)).toMatchObject({ ...config, status: 'pass' });
    });
  });

  it('does not re-run twice on self-compare --fresh and offsets runNumber on repeated runs', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1 prompt' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([{ name: 'c1', inputText: 'in', expectedCriteria: 'crit' }])
    );
    await cmdTestImport('grocer', casesPath);

    let fetchCount = 0;
    installFetchFake(
      (call) => {
        fetchCount += 1;
        const body = parseRequestBody(call);
        if (String((body.messages as Array<{ content: string }>).at(0)?.content).includes('judge')) {
          return jsonResponse(
            200,
            makeChatCompletion(JSON.stringify({ passed: true, reason: 'ok' }), DEFAULT_GROQ_EXECUTION_MODEL)
          );
        }
        return jsonResponse(200, makeChatCompletion('answer', DEFAULT_GROQ_EXECUTION_MODEL));
      },
      [GROQ_URL]
    );

    await cmdRun('grocer', { runs: '2', provider: 'groq', apiKey: 'gsk_test' });
    expect(fetchCount).toBe(4);

    fetchCount = 0;
    await cmdCompare('grocer', '1', '1', {
      runs: '2',
      fresh: true,
      provider: 'groq',
      apiKey: 'gsk_test',
    });
    expect(fetchCount).toBe(4);
    expect(process.exitCode).toBeUndefined();
    expect(plainLogs(capture)).toContain("Verdict: CAN'T TELL");

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('grocer');
      const v1 = await adapter.getVersionByNumber(prompt!.id, 1);
      const attempts = await adapter.listAttempts(v1!.id);
      expect(attempts.map((a) => a.runNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    });
  });

  it('sets exitCode=1 on UNRELIABLE comparisons and supports --fresh backfills', async () => {
    const project = setupProject();
    await cmdAdd('grocer', { content: 'v1 prompt' });
    await cmdAdd('grocer', { content: 'v2 prompt' });

    const casesPath = join(project.dir, 'cases.json');
    writeFileSync(
      casesPath,
      JSON.stringify([{ name: 'c1', inputText: 'in', expectedCriteria: 'crit' }])
    );
    await cmdTestImport('grocer', casesPath);

    let judgeSeq = 0;
    installFetchFake(
      (call) => {
        const body = parseRequestBody(call);
        if (String((body.messages as Array<{ content: string }>).at(0)?.content).includes('judge')) {
          judgeSeq += 1;
          if (judgeSeq <= 2) {
            return jsonResponse(200, makeChatCompletion('garbage', DEFAULT_GROQ_EXECUTION_MODEL));
          }
          return jsonResponse(
            200,
            makeChatCompletion(JSON.stringify({ passed: true, reason: 'ok' }), DEFAULT_GROQ_EXECUTION_MODEL)
          );
        }
        return jsonResponse(200, makeChatCompletion('output', DEFAULT_GROQ_EXECUTION_MODEL));
      },
      [GROQ_URL]
    );

    await cmdCompare('grocer', '1', '2', { runs: '2', provider: 'groq', apiKey: 'gsk_test' });
    expect(process.exitCode).toBe(1);
    expect(plainLogs(capture)).toContain('Verdict: UNRELIABLE');

    process.exitCode = undefined;
    capture.logs.length = 0;
    await cmdCompare('grocer', '1', '2', {
      runs: '2',
      fresh: true,
      provider: 'groq',
      apiKey: 'gsk_test',
    });
    expect(process.exitCode).toBeUndefined();
    expect(plainLogs(capture)).toContain("Verdict: CAN'T TELL");
  });
});
