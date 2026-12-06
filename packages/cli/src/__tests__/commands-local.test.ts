/**
 * Command-level tests for the local (offline) gitforprompts commands:
 * init, add, list, history, diff, test-add, and auth/config behavior.
 *
 * Uses temp project dirs, the real SQLite adapter, and no network.
 */

import { describe, it, expect, afterEach, afterAll, vi } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { PromptBundle } from '@gfp/core';
import { cmdInit } from '../commands/init.js';
import { cmdAdd } from '../commands/add.js';
import { cmdList } from '../commands/list.js';
import { cmdHistory } from '../commands/history.js';
import { cmdDiff } from '../commands/diff.js';
import { cmdTestAdd } from '../commands/test-add.js';
import { cmdAuth } from '../commands/auth.js';
import { initGfpDir, loadConfig, updateConfig } from '../config.js';
import {
  captureConsole,
  cleanupTempDirs,
  createTempProject,
  plainErrors,
  plainLogs,
  ProcessExitError,
  readConfigFile,
  stubCwd,
  stubProcessExit,
  withAdapter,
  type ConsoleCapture,
  type TempProject,
} from './cli-test-helpers.js';

const DEFAULT_BASE_URL = 'https://gitforprompts.vercel.app';
const tempDirs: string[] = [];
let capture: ConsoleCapture;

function setupProject(prefix?: string): TempProject {
  const project = createTempProject(prefix);
  tempDirs.push(project.dir);
  stubCwd(project.dir);
  capture = captureConsole();
  return project;
}

function setupInitializedProject(prefix?: string): TempProject {
  const project = setupProject(prefix);
  initGfpDir(project.dir);
  return project;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.exitCode = undefined;
});

afterAll(() => {
  cleanupTempDirs(tempDirs);
});

// ─── init ────────────────────────────────────────────────────────────────────

describe('init command', () => {
  it('creates .gitforprompts, default config, and an initialized SQLite database', async () => {
    const project = setupProject();

    await cmdInit();

    const out = plainLogs(capture);
    expect(out).toContain('Initialized gitforprompts project');
    expect(out).toContain(`Database: ${join(project.gfpDir, 'bundles.db')}`);
    expect(out).toContain(`Config:   ${join(project.gfpDir, 'config.json')}`);
    expect(out).toContain('gitforprompts add <name> [content]');

    expect(existsSync(join(project.gfpDir, 'bundles.db'))).toBe(true);
    expect(readConfigFile(project.gfpDir)).toEqual({ baseUrl: DEFAULT_BASE_URL });

    await withAdapter(project.gfpDir, async (adapter) => {
      expect(await adapter.listPrompts()).toEqual([]);
    });
  });

  it('works when the project path contains spaces', async () => {
    const project = setupProject('gfp cli space-');
    expect(project.dir).toContain(' ');

    await cmdInit();

    expect(existsSync(join(project.gfpDir, 'config.json'))).toBe(true);
    const filePath = join(project.dir, 'prompt note.txt');
    writeFileSync(filePath, 'Space-safe prompt body');

    await cmdAdd('spaced-prompt', { file: filePath });

    expect(plainLogs(capture)).toContain('Saved as v1');
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('spaced-prompt');
      if (!prompt) throw new Error('spaced-prompt was not created');
      const latest = await adapter.getLatestVersion(prompt.id);
      expect(latest?.content).toBe('Space-safe prompt body');
    });
  });

  it('is idempotent and preserves an existing api key', async () => {
    const project = setupInitializedProject();
    updateConfig({ apiKey: 'gfp_live_keep' }, project.gfpDir);

    await cmdInit();

    expect(readConfigFile(project.gfpDir)).toMatchObject({
      apiKey: 'gfp_live_keep',
      baseUrl: DEFAULT_BASE_URL,
    });
  });

  it('keeps using a legacy .gfp directory when present', async () => {
    const project = setupProject();
    mkdirSync(join(project.dir, '.gfp'), { recursive: true });

    await cmdInit();

    expect(existsSync(join(project.dir, '.gfp', 'config.json'))).toBe(true);
    expect(existsSync(join(project.dir, '.gitforprompts'))).toBe(false);
  });

  it('reports the not-a-project error and exits with code 1', async () => {
    setupProject();
    const exit = stubProcessExit();

    await expect(cmdList()).rejects.toBeInstanceOf(ProcessExitError);
    await expect(cmdList()).rejects.toMatchObject({ code: 1 });

    expect(plainErrors(capture)).toContain(
      'Not a gitforprompts project. Run: gitforprompts init'
    );
    expect(exit).toHaveBeenCalledWith(1);
  });
});

// ─── auth / config ──────────────────────────────────────────────────────────

describe('auth command and config', () => {
  it('saves a gfp_live_ key with the default base URL', () => {
    const project = setupInitializedProject();

    cmdAuth('gfp_live_abc123', {});

    const out = plainLogs(capture);
    expect(out).toContain('API key saved');
    expect(out).toContain(`Base URL: ${DEFAULT_BASE_URL}`);
    expect(out).toContain('gitforprompts push <name>');
    expect(readConfigFile(project.gfpDir)).toEqual({
      baseUrl: DEFAULT_BASE_URL,
      apiKey: 'gfp_live_abc123',
    });
    expect(process.exitCode).toBeUndefined();
  });

  it('saves a custom base URL with --url', () => {
    const project = setupInitializedProject();

    cmdAuth('gfp_live_custom', { url: 'https://api.example.test' });

    expect(plainLogs(capture)).toContain('Base URL: https://api.example.test');
    expect(readConfigFile(project.gfpDir)).toEqual({
      baseUrl: 'https://api.example.test',
      apiKey: 'gfp_live_custom',
    });
  });

  it('rejects keys without the gfp_live_ prefix without changing config', () => {
    const project = setupInitializedProject();

    cmdAuth('sk-live-123', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('API key must start with gfp_live_');
    expect(plainLogs(capture)).not.toContain('API key saved');
    expect(readConfigFile(project.gfpDir)).toEqual({ baseUrl: DEFAULT_BASE_URL });
  });

  it('rejects an empty key before requiring a project', () => {
    setupProject();

    cmdAuth('', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key is required. Usage: gitforprompts auth <api-key>'
    );
  });

  it('exits with code 1 when no project has been initialized', () => {
    setupProject();
    stubProcessExit();

    expect(() => cmdAuth('gfp_live_orphan', {})).toThrow(ProcessExitError);
    expect(plainErrors(capture)).toContain(
      'Not a gitforprompts project. Run: gitforprompts init'
    );
  });

  it('recovers from a corrupt config file on the next auth', () => {
    const project = setupInitializedProject();
    writeFileSync(join(project.gfpDir, 'config.json'), '{not valid json');

    expect(loadConfig(project.gfpDir)).toEqual({ baseUrl: DEFAULT_BASE_URL });

    cmdAuth('gfp_live_recovered', {});

    expect(readConfigFile(project.gfpDir)).toEqual({
      baseUrl: DEFAULT_BASE_URL,
      apiKey: 'gfp_live_recovered',
    });
  });
});

// ─── add ─────────────────────────────────────────────────────────────────────

describe('add command', () => {
  it('creates a prompt from inline content and reports variables', async () => {
    const project = setupInitializedProject();

    await cmdAdd('greeting', { content: 'Hello {{name}}, welcome to {{place}}' });

    const out = plainLogs(capture);
    expect(out).toContain('Created prompt: greeting');
    expect(out).toContain('Saved as v1');
    expect(out).toContain('Variables: {{name}}, {{place}}');
    expect(out).toContain('Model: groq/llama-3.3-70b-versatile');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('greeting');
      if (!prompt) throw new Error('greeting was not created');
      const latest = await adapter.getLatestVersion(prompt.id);
      expect(latest?.content).toBe('Hello {{name}}, welcome to {{place}}');
      expect(latest?.bundle?.modelConfig.provider).toBe('groq');
      expect(latest?.variables).toEqual(['name', 'place']);
      expect(latest?.createdBy).toBe('local');
    });
  });

  it('appends a new version with a commit message', async () => {
    const project = setupInitializedProject();

    await cmdAdd('greeting', { content: 'v1 body' });
    await cmdAdd('greeting', { content: 'v2 body', message: 'tighten copy' });

    const out = plainLogs(capture);
    expect(out).toContain('Created prompt: greeting');
    expect(out).toContain('Saved as v1');
    expect(out).toContain('Saved as v2');
    expect(out).toContain('Message: tighten copy');

    await withAdapter(project.gfpDir, async (adapter) => {
      expect(await adapter.listPrompts()).toHaveLength(1);
      const prompt = await adapter.getPromptByName('greeting');
      if (!prompt) throw new Error('greeting was not created');
      const versions = await adapter.listVersions(prompt.id);
      expect(versions.map((v) => v.versionNumber)).toEqual([2, 1]);
      expect(versions[0].commitMessage).toBe('tighten copy');
      expect(versions[0].content).toBe('v2 body');
    });
  });

  it('accepts a full bundle JSON file and reports its model', async () => {
    const project = setupInitializedProject();
    const bundlePath = join(project.dir, 'bundle file.json');
    writeFileSync(
      bundlePath,
      JSON.stringify({
        systemPrompt: 'You are terse.',
        userTemplate: 'Summarize {{text}}',
        modelConfig: { provider: 'openai', model: 'gpt-4o', temperature: 0.2 },
      })
    );

    await cmdAdd('summarizer', { bundle: bundlePath });

    const out = plainLogs(capture);
    expect(out).toContain('Saved as v1');
    expect(out).toContain('Model: openai/gpt-4o');
    expect(out).toContain('Variables: {{text}}');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('summarizer');
      if (!prompt) throw new Error('summarizer was not created');
      const latest = await adapter.getLatestVersion(prompt.id);
      expect(latest?.content).toBe('Summarize {{text}}');
      expect(latest?.bundle?.systemPrompt).toBe('You are terse.');
      expect(latest?.bundle?.modelConfig.temperature).toBe(0.2);
    });
  });

  it('errors when --file or --bundle points at a missing file', async () => {
    const project = setupInitializedProject();
    const missing = join(project.dir, 'missing.txt');

    await cmdAdd('ghost-file', { file: missing });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(`File not found: ${missing}`);

    process.exitCode = undefined;
    capture.errors.length = 0;
    await cmdAdd('ghost-bundle', { bundle: missing });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(`File not found: ${missing}`);

    await withAdapter(project.gfpDir, async (adapter) => {
      expect(await adapter.listPrompts()).toEqual([]);
    });
  });

  it('requires content through one of the three inputs', async () => {
    setupInitializedProject();

    await cmdAdd('empty-prompt', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Provide prompt content: gitforprompts add <name> "your prompt" or use --file / --bundle'
    );
  });

  it('rejects an empty prompt name before touching the project', async () => {
    const project = setupProject();

    await cmdAdd('', { content: 'x' });

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Prompt name is required. Usage: gitforprompts add <name> [content]'
    );
    expect(existsSync(join(project.dir, '.gitforprompts'))).toBe(false);
  });
});

// ─── list ────────────────────────────────────────────────────────────────────

describe('list command', () => {
  it('prints the empty-state hint when there are no prompts', async () => {
    setupInitializedProject();

    await cmdList();

    expect(plainLogs(capture)).toContain(
      'No prompts yet. Run: gitforprompts add <name> [content]'
    );
  });

  it('lists local-only and cloud-synced prompts', async () => {
    const project = setupInitializedProject();
    await cmdAdd('alpha', { content: 'Alpha body' });
    await cmdAdd('beta', { content: 'Beta body' });
    await withAdapter(project.gfpDir, async (adapter) => {
      const beta = await adapter.getPromptByName('beta');
      if (!beta) throw new Error('beta was not created');
      adapter.setCloudPromptId(beta.id, 'cloud-beta-id');
    });

    await cmdList();

    const out = plainLogs(capture);
    expect(out).toContain('2 prompt(s)');
    expect(out).toContain('alpha');
    expect(out).toContain('local only');
    expect(out).toContain('beta');
    expect(out).toContain('synced');
    expect(out).toContain('Updated:');
    expect(out).toContain('Run `gitforprompts history <name>`');
  });
});

// ─── history ─────────────────────────────────────────────────────────────────

describe('history command', () => {
  it('shows versions with model, message, variables, and a single current marker', async () => {
    const project = setupInitializedProject();
    const bundle: PromptBundle = {
      systemPrompt: 'You are helpful.',
      userTemplate: 'Hi {{name}}',
      modelConfig: { provider: 'groq', model: 'llama-3.3-70b-versatile', temperature: 0.7 },
    };
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.createPrompt({ name: 'support' });
      await adapter.insertVersion({
        promptId: prompt.id,
        content: 'Hi {{name}}',
        bundle,
        commitMessage: 'first cut',
        variables: ['name'],
      });
      await adapter.insertVersion({
        promptId: prompt.id,
        content: 'plain text body',
      });
    });

    await cmdHistory('support');

    const out = plainLogs(capture);
    expect(out).toContain('support — 2 version(s)');
    expect(out).toContain('v1');
    expect(out).toContain('v2');
    expect(out).toContain('text-only');
    expect(out).toContain('groq/llama-3.3-70b-versatile');
    expect(out).toContain('first cut');
    expect(out).toContain('[{{name}}]');

    const currentLines = out.split('\n').filter((line) => line.includes('← current'));
    expect(currentLines).toHaveLength(1);
    expect(currentLines[0]).toContain('v2');
  });

  it('reports a missing prompt and exits with code 1', async () => {
    setupInitializedProject();

    await cmdHistory('ghost');

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Prompt "ghost" not found');
  });

  it('reports a prompt with no versions', async () => {
    const project = setupInitializedProject();
    await withAdapter(project.gfpDir, async (adapter) => {
      await adapter.createPrompt({ name: 'empty' });
    });

    await cmdHistory('empty');

    expect(plainLogs(capture)).toContain('No versions found for "empty"');
    expect(process.exitCode).toBeUndefined();
  });

  it('rejects an empty prompt name', async () => {
    setupProject();

    await cmdHistory('');

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Prompt name is required. Usage: gitforprompts history <name>'
    );
  });
});

// ─── diff ────────────────────────────────────────────────────────────────────

describe('diff command', () => {
  it('prints a text diff between two bundle-less legacy versions', async () => {
    const project = setupInitializedProject();
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.createPrompt({ name: 'copy' });
      await adapter.insertVersion({ promptId: prompt.id, content: 'line one' });
      await adapter.insertVersion({ promptId: prompt.id, content: 'line two' });
    });

    await cmdDiff('copy', '1', '2');

    const out = plainLogs(capture);
    expect(out).toContain('copy — v1 → v2');
    expect(out).toContain('[MODIFIED] content');
    expect(out).toContain('- line one');
    expect(out).toContain('+ line two');
    expect(process.exitCode).toBeUndefined();
  });

  it('prints a structural bundle diff and accepts v-prefixed numbers', async () => {
    const project = setupInitializedProject();
    const baseBundle: PromptBundle = {
      systemPrompt: 'You are helpful.',
      userTemplate: 'Review {{code}}',
      modelConfig: { provider: 'groq', model: 'llama-3.3-70b-versatile', temperature: 0.7 },
    };
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.createPrompt({ name: 'reviewer' });
      await adapter.insertVersion({
        promptId: prompt.id,
        content: baseBundle.userTemplate,
        bundle: baseBundle,
        variables: ['code'],
      });
      await adapter.insertVersion({
        promptId: prompt.id,
        content: baseBundle.userTemplate,
        bundle: {
          ...baseBundle,
          modelConfig: { ...baseBundle.modelConfig, temperature: 0.2 },
        },
        variables: ['code'],
      });
    });

    await cmdDiff('reviewer', 'v1', 'v2');

    const out = plainLogs(capture);
    expect(out).toContain('reviewer — v1 → v2');
    expect(out).toContain('1 field(s) changed: modelConfig');
    expect(out).toContain('[MODIFIED] modelConfig');
    expect(out).toContain('"temperature": 0.7');
    expect(out).toContain('"temperature": 0.2');
  });

  it('reports when two versions are identical', async () => {
    setupInitializedProject();
    await cmdAdd('stable', { content: 'unchanged body' });
    await cmdAdd('stable', { content: 'unchanged body' });

    await cmdDiff('stable', '1', '2');

    expect(plainLogs(capture)).toContain('No changes between these versions.');
  });

  it('reports missing prompts and versions', async () => {
    setupInitializedProject();
    await cmdAdd('copy', { content: 'only version' });

    await cmdDiff('ghost', '1', '2');
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Prompt "ghost" not found');

    process.exitCode = undefined;
    capture.errors.length = 0;
    await cmdDiff('copy', '1', '9');
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Version 9 not found');

    process.exitCode = undefined;
    capture.errors.length = 0;
    await cmdDiff('copy', '9', '2');
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Version 9 not found');
  });

  it('rejects non-integer versions and missing arguments before touching the project', async () => {
    setupProject();

    await cmdDiff('copy', 'abc', '2');
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Version numbers must be integers (e.g., 1, 2 or v1, v2)'
    );

    process.exitCode = undefined;
    capture.errors.length = 0;
    await cmdDiff('', '', '');
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Usage: gitforprompts diff <name> <v1> <v2>');
  });
});

// ─── test-add ────────────────────────────────────────────────────────────────

describe('test-add command', () => {
  it('adds a named test case to a local prompt', async () => {
    const project = setupInitializedProject();
    await cmdAdd('support', { content: 'Answer support questions.' });

    await cmdTestAdd('support', {
      testName: 'refund path',
      input: 'I want a refund',
      criteria: 'offers a refund option',
    });

    const out = plainLogs(capture);
    expect(out).toContain('Added test case: refund path');
    expect(out).toContain('Input:    I want a refund');
    expect(out).toContain('Criteria: offers a refund option');
    expect(out).toContain('Run tests with: gitforprompts run support');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('support');
      if (!prompt) throw new Error('support was not created');
      const testCases = await adapter.listTestCases(prompt.id);
      expect(testCases).toHaveLength(1);
      expect(testCases[0]).toMatchObject({
        name: 'refund path',
        inputText: 'I want a refund',
        expectedCriteria: 'offers a refund option',
      });
    });
  });

  it('generates a timestamped default test name', async () => {
    const project = setupInitializedProject();
    await cmdAdd('support', { content: 'Answer support questions.' });

    await cmdTestAdd('support', { input: 'hello', criteria: 'is polite' });

    expect(plainLogs(capture)).toMatch(/Added test case: Test \d+/);
    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('support');
      if (!prompt) throw new Error('support was not created');
      const testCases = await adapter.listTestCases(prompt.id);
      expect(testCases[0].name).toMatch(/^Test \d+$/);
    });
  });

  it('requires --input and --criteria', async () => {
    setupProject();

    await cmdTestAdd('support', { criteria: 'x' });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      '--input is required. Example: --input "Hello, how do I cancel my order?"'
    );

    process.exitCode = undefined;
    capture.errors.length = 0;
    await cmdTestAdd('support', { input: 'hello' });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      '--criteria is required. Example: --criteria "should offer a refund option"'
    );
  });

  it('rejects an empty name and a missing prompt', async () => {
    setupProject();

    await cmdTestAdd('', { input: 'hello', criteria: 'polite' });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Prompt name is required. Usage: gitforprompts test-add <name>'
    );

    process.exitCode = undefined;
    capture.errors.length = 0;
    initGfpDir(process.cwd());
    await cmdTestAdd('ghost', { input: 'hello', criteria: 'polite' });
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Prompt "ghost" not found. Run: gitforprompts add ghost [content]'
    );
  });
});
