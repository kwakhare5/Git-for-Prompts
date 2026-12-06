/**
 * Command-level tests for `gitforprompts run` (local AI evals).
 *
 * AI provider calls are the only outbound boundary and are served by a
 * fake fetch allowlisted to the provider URL under test. No real network.
 */

import { describe, it, expect, afterEach, afterAll, vi } from 'vitest';
import { GROQ_URL, OPENROUTER_URL, type PromptBundle } from '@gfp/core';
import { cmdRun } from '../commands/run.js';
import { initGfpDir, updateConfig } from '../config.js';
import {
  captureConsole,
  cleanupTempDirs,
  createTempProject,
  installFetchFake,
  jsonResponse,
  parseRequestBody,
  plainErrors,
  plainLogs,
  ProcessExitError,
  stubCwd,
  stubProcessExit,
  textResponse,
  withAdapter,
  type ConsoleCapture,
  type FetchCall,
  type TempProject,
} from './cli-test-helpers.js';

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
const RAW_PROVIDER_URL = 'https://raw-provider.fake.test/chat/completions';
const tempDirs: string[] = [];
let capture: ConsoleCapture;

function makeProject(): TempProject {
  const project = createTempProject('gfp-cli-run-');
  tempDirs.push(project.dir);
  stubCwd(project.dir);
  capture = captureConsole();
  initGfpDir(project.dir);
  return project;
}

function executionBundle(): PromptBundle {
  return {
    systemPrompt: 'You are a support agent.',
    userTemplate: 'User says:',
    modelConfig: { provider: 'groq', model: 'llama-3.3-70b-versatile', temperature: 0.7 },
  };
}

interface SeedOptions {
  name?: string;
  bundle?: PromptBundle;
  testCases?: Array<{ name: string; input: string; criteria: string }>;
}

async function seedRunnable(
  gfpDir: string,
  options: SeedOptions = {}
): Promise<{ promptId: string; versionId: string }> {
  const name = options.name ?? 'assistant';
  const bundle = options.bundle ?? executionBundle();
  const testCases = options.testCases ?? [
    { name: 'refund', input: 'I want a refund', criteria: 'offers a refund option' },
  ];
  return withAdapter(gfpDir, async (adapter) => {
    const prompt = await adapter.createPrompt({ name });
    const version = await adapter.insertVersion({
      promptId: prompt.id,
      content: bundle.userTemplate,
      bundle,
      commitMessage: 'seed',
    });
    for (const testCase of testCases) {
      await adapter.createTestCase({
        promptId: prompt.id,
        name: testCase.name,
        inputText: testCase.input,
        expectedCriteria: testCase.criteria,
      });
    }
    return { promptId: prompt.id, versionId: version.id };
  });
}

function aiHandler(
  executionOutput: string = 'Sorry, here is a refund.',
  evaluationResponse: string = '{"passed": true, "reason": "offers a refund"}'
) {
  return (call: FetchCall): Response => {
    const body = parseRequestBody(call);
    if (body['response_format']) {
      return jsonResponse(200, { choices: [{ message: { content: evaluationResponse } }] });
    }
    return jsonResponse(200, { choices: [{ message: { content: executionOutput } }] });
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  process.exitCode = undefined;
});

afterAll(() => {
  cleanupTempDirs(tempDirs);
});

describe('run command', () => {
  it('executes and evaluates a test case, then persists the result', async () => {
    const project = makeProject();
    const seeded = await seedRunnable(project.gfpDir);
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai', model: 'gpt-test', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(2);
    const [execution, evaluation] = fake.calls;

    expect(execution.method).toBe('POST');
    expect(execution.url).toBe(OPENAI_CHAT_URL);
    expect(execution.headers['Authorization']).toBe('Bearer sk-test');
    expect(execution.headers['Content-Type']).toBe('application/json');

    const executionBody = parseRequestBody(execution);
    expect(executionBody['model']).toBe('gpt-test');
    expect(executionBody['temperature']).toBe(0.7);
    expect(executionBody['messages']).toEqual([
      { role: 'system', content: 'You are a support agent.' },
      { role: 'user', content: 'User says:\n\nI want a refund' },
    ]);
    expect(executionBody).not.toHaveProperty('response_format');

    const evaluationBody = parseRequestBody(evaluation);
    expect(evaluation.url).toBe(OPENAI_CHAT_URL);
    expect(evaluationBody['response_format']).toEqual({ type: 'json_object' });
    expect(evaluationBody['temperature']).toBe(0.1);
    expect(evaluationBody['model']).toBe('gpt-test');
    const judgeMessages = evaluationBody['messages'] as Array<{ role: string; content: string }>;
    expect(judgeMessages).toHaveLength(1);
    expect(judgeMessages[0].role).toBe('user');
    expect(judgeMessages[0].content).toContain('Sorry, here is a refund.');
    expect(judgeMessages[0].content).toContain('offers a refund option');

    const out = plainLogs(capture);
    expect(out).toContain('Running 1 test(s) for "assistant" v1');
    expect(out).toContain('Provider: openai  Model: gpt-test');
    expect(out).toContain('✓ refund — offers a refund');
    expect(out).toContain('1 passed  0 failed');
    expect(process.exitCode).toBeUndefined();

    await withAdapter(project.gfpDir, async (adapter) => {
      const results = await adapter.getTestResults(seeded.versionId);
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({
        passed: true,
        actualOutput: 'Sorry, here is a refund.',
      });
    });
  });

  it('reads the provider API key from the environment', async () => {
    const project = makeProject();
    await seedRunnable(project.gfpDir);
    vi.stubEnv('GROQ_API_KEY', 'env-groq-key');
    const fake = installFetchFake(aiHandler(), [GROQ_URL]);

    await cmdRun('assistant', { provider: 'groq' });

    expect(fake.calls[0].url).toBe(GROQ_URL);
    expect(fake.calls[0].headers['Authorization']).toBe('Bearer env-groq-key');
    const body = parseRequestBody(fake.calls[0]);
    expect(body['model']).toBe('llama-3.3-70b-versatile');
    expect(plainLogs(capture)).toContain('Provider: groq  Model: llama-3.3-70b-versatile');
  });

  it('uses defaultProvider from the project config', async () => {
    const project = makeProject();
    await seedRunnable(project.gfpDir);
    updateConfig({ defaultProvider: 'openrouter' }, project.gfpDir);
    vi.stubEnv('OPENROUTER_API_KEY', 'env-openrouter-key');
    const fake = installFetchFake(aiHandler(), [OPENROUTER_URL]);

    await cmdRun('assistant', {});

    expect(fake.calls[0].url).toBe(OPENROUTER_URL);
    expect(fake.calls[0].headers['Authorization']).toBe('Bearer env-openrouter-key');
    expect(plainLogs(capture)).toContain('Provider: openrouter');
  });

  it('accepts a raw URL as the provider', async () => {
    const project = makeProject();
    await seedRunnable(project.gfpDir);
    const fake = installFetchFake(aiHandler(), [RAW_PROVIDER_URL]);

    await cmdRun('assistant', { provider: RAW_PROVIDER_URL, apiKey: 'raw-key' });

    expect(fake.calls[0].url).toBe(RAW_PROVIDER_URL);
    expect(fake.calls[0].headers['Authorization']).toBe('Bearer raw-key');
    expect(plainLogs(capture)).toContain(`Provider: ${RAW_PROVIDER_URL}`);
  });

  it('reports the missing API key message with the env var name', async () => {
    makeProject();
    vi.stubEnv('OPENAI_API_KEY', '');
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai' });

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'No API key found. Provide with --api-key or set OPENAI_API_KEY env var'
    );
  });

  it('reports a missing prompt', async () => {
    makeProject();
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('ghost', { provider: 'openai', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Prompt "ghost" not found');
  });

  it('reports a prompt without versions', async () => {
    const project = makeProject();
    await withAdapter(project.gfpDir, async (adapter) => {
      await adapter.createPrompt({ name: 'nover' });
    });
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('nover', { provider: 'openai', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('No versions found for "nover"');
  });

  it('warns and skips when the prompt has no test cases', async () => {
    const project = makeProject();
    await seedRunnable(project.gfpDir, { testCases: [] });
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(0);
    expect(plainLogs(capture)).toContain('No test cases found. Create test cases first.');
    expect(process.exitCode).toBeUndefined();
  });

  it('reports provider HTTP failures per test case without persisting results', async () => {
    const project = makeProject();
    const seeded = await seedRunnable(project.gfpDir);
    const fake = installFetchFake(() => textResponse(500, 'quota exceeded'), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(1);
    const out = plainLogs(capture);
    expect(out).toContain('✗ refund — Error: AI API error 500: quota exceeded');
    expect(out).toContain('0 passed  0 failed  1 errors');

    await withAdapter(project.gfpDir, async (adapter) => {
      expect(await adapter.getTestResults(seeded.versionId)).toEqual([]);
    });
  });

  it('treats an unparsable evaluator response as a failed test', async () => {
    const project = makeProject();
    const seeded = await seedRunnable(project.gfpDir);
    installFetchFake(aiHandler('Here is a refund.', 'not json at all'), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' });

    const out = plainLogs(capture);
    expect(out).toContain('✗ refund — Evaluator returned an invalid response format');
    expect(out).toContain('0 passed  1 failed');

    await withAdapter(project.gfpDir, async (adapter) => {
      const results = await adapter.getTestResults(seeded.versionId);
      expect(results).toHaveLength(1);
      expect(results[0].passed).toBe(false);
      expect(results[0].actualOutput).toBe('Here is a refund.');
    });
  });

  it('treats an evaluator response with the wrong shape as a failed test', async () => {
    const project = makeProject();
    await seedRunnable(project.gfpDir);
    installFetchFake(aiHandler('Here is a refund.', '{"passed": "yes", "reason": 42}'), [
      OPENAI_CHAT_URL,
    ]);

    await cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' });

    expect(plainLogs(capture)).toContain('Evaluator returned an invalid response format');
    expect(plainLogs(capture)).toContain('0 passed  1 failed');
  });

  it('runs every test case and persists one result per case', async () => {
    const project = makeProject();
    const seeded = await seedRunnable(project.gfpDir, {
      testCases: [
        { name: 'refund', input: 'I want a refund', criteria: 'offers a refund option' },
        { name: 'greeting', input: 'Hi', criteria: 'is polite' },
      ],
    });
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' });

    expect(fake.calls).toHaveLength(4);
    const out = plainLogs(capture);
    expect(out).toContain('Running 2 test(s) for "assistant" v1');
    expect(out).toContain('✓ refund');
    expect(out).toContain('✓ greeting');
    expect(out).toContain('2 passed  0 failed');

    await withAdapter(project.gfpDir, async (adapter) => {
      const results = await adapter.getTestResults(seeded.versionId);
      expect(results).toHaveLength(2);
      expect(results.every((result) => result.passed)).toBe(true);
    });
  });

  it('fails with the not-a-project error before resolving the provider', async () => {
    const dir = createTempProject('gfp-cli-run-');
    tempDirs.push(dir.dir);
    stubCwd(dir.dir);
    capture = captureConsole();
    stubProcessExit();
    const fake = installFetchFake(aiHandler(), [OPENAI_CHAT_URL]);

    await expect(
      cmdRun('assistant', { provider: 'openai', apiKey: 'sk-test' })
    ).rejects.toBeInstanceOf(ProcessExitError);

    expect(fake.calls).toHaveLength(0);
    expect(plainErrors(capture)).toContain(
      'Not a gitforprompts project. Run: gitforprompts init'
    );
  });
});
