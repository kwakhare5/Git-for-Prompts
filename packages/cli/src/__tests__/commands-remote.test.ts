/**
 * Command-level tests for the cloud sync commands (push / pull).
 *
 * Every request must go to the fake cloud base URL stored in the temp
 * project's config; the fetch fake throws on any other URL, so no real
 * network access is possible.
 */

import { describe, it, expect, afterEach, afterAll, vi } from 'vitest';
import type { PromptBundle } from '@gfp/core';
import { cmdPush } from '../commands/push.js';
import { cmdPull } from '../commands/pull.js';
import { initGfpDir, updateConfig } from '../config.js';
import {
  captureConsole,
  cleanupTempDirs,
  createTempProject,
  FAKE_CLOUD_BASE,
  installFetchFake,
  jsonResponse,
  parseRequestBody,
  plainErrors,
  plainLogs,
  ProcessExitError,
  seedLocalPrompt,
  stubCwd,
  stubProcessExit,
  textResponse,
  withAdapter,
  type ConsoleCapture,
  type TempProject,
} from './cli-test-helpers.js';

const API_KEY = 'gfp_live_test_key';
const tempDirs: string[] = [];
let capture: ConsoleCapture;

function makeProject(): TempProject {
  const project = createTempProject('gfp-cli-remote-');
  tempDirs.push(project.dir);
  stubCwd(project.dir);
  capture = captureConsole();
  initGfpDir(project.dir);
  return project;
}

function authenticate(project: TempProject): void {
  updateConfig({ apiKey: API_KEY, baseUrl: FAKE_CLOUD_BASE }, project.gfpDir);
}

function sampleBundle(): PromptBundle {
  return {
    systemPrompt: 'You summarize text.',
    userTemplate: 'Summarize: {{text}}',
    modelConfig: { provider: 'groq', model: 'llama-3.3-70b-versatile', temperature: 0.3 },
  };
}

function unhandled(call: { method: string; url: string }): never {
  throw new Error(`Unhandled request: ${call.method} ${call.url}`);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.exitCode = undefined;
});

afterAll(() => {
  cleanupTempDirs(tempDirs);
});

// ─── push ────────────────────────────────────────────────────────────────────

describe('push command', () => {
  it('pushes a bundle after name lookup and caches the cloud prompt id', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'summarizer',
      content: 'Summarize: {{text}}',
      bundle: sampleBundle(),
      commitMessage: 'first cut',
      variables: ['text'],
    });

    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts?name=summarizer`) {
        return jsonResponse(200, { promptId: 'cloud-1' });
      }
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/cloud-1/versions`) {
        return jsonResponse(201, { versionNumber: 4 });
      }
      return unhandled(call);
    });

    await cmdPush('summarizer', {});

    expect(fake.calls).toHaveLength(2);
    const [lookup, push] = fake.calls;

    expect(lookup.method).toBe('GET');
    expect(lookup.url).toBe(`${FAKE_CLOUD_BASE}/api/v1/prompts?name=summarizer`);
    expect(lookup.headers['Authorization']).toBe(`Bearer ${API_KEY}`);
    expect(lookup.headers['Content-Type']).toBe('application/json');
    expect(lookup.headers['User-Agent']).toBe('gitforprompts-cli/1.0.0');
    expect(lookup.body).toBeUndefined();

    expect(push.method).toBe('POST');
    expect(push.url).toBe(`${FAKE_CLOUD_BASE}/api/v1/prompts/cloud-1/versions`);
    expect(push.headers['Authorization']).toBe(`Bearer ${API_KEY}`);
    const body = parseRequestBody(push);
    expect(body['commitMessage']).toBe('first cut');
    expect(body['bundle']).toEqual(sampleBundle());
    expect(body).not.toHaveProperty('content');

    const out = plainLogs(capture);
    expect(out).toContain('Pushed as cloud v4');
    expect(out).toContain('Cloud prompt ID cached for future pushes');
    expect(process.exitCode).toBeUndefined();

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('summarizer');
      expect(prompt?.cloudPromptId).toBe('cloud-1');
    });
  });

  it('reuses a cached cloud prompt id instead of looking up by name', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'cached',
      content: 'Cached body',
      cloudPromptId: 'cached-9',
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/cached-9/versions`) {
        return jsonResponse(201, { versionNumber: 2 });
      }
      return unhandled(call);
    });

    await cmdPush('cached', {});

    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].url).toBe(`${FAKE_CLOUD_BASE}/api/v1/prompts/cached-9/versions`);
    expect(plainLogs(capture)).toContain('Pushed as cloud v2');
  });

  it('honors --cloud-id and --message overrides', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'manual',
      content: 'Manual body',
      commitMessage: 'original message',
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/manual-id/versions`) {
        return jsonResponse(201, { versionNumber: 1 });
      }
      return unhandled(call);
    });

    await cmdPush('manual', { cloudId: 'manual-id', message: 'override message' });

    expect(fake.calls).toHaveLength(1);
    expect(parseRequestBody(fake.calls[0])['commitMessage']).toBe('override message');
  });

  it('sends legacy content instead of a bundle when the version has none', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'legacy',
      content: 'Plain legacy text',
      bundle: null,
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') {
        return jsonResponse(200, { promptId: 'legacy-1' });
      }
      if (call.method === 'POST') {
        return jsonResponse(201, { versionNumber: 1 });
      }
      return unhandled(call);
    });

    await cmdPush('legacy', {});

    const body = parseRequestBody(fake.calls[1]);
    expect(body['content']).toBe('Plain legacy text');
    expect(body).not.toHaveProperty('bundle');
    expect(body).not.toHaveProperty('commitMessage');
  });

  it('looks up by name with URL encoding when no cloud id is cached', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'my prompt',
      content: 'Spaced body',
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') {
        return jsonResponse(200, { promptId: 'space-1' });
      }
      if (call.method === 'POST') {
        return jsonResponse(201, { versionNumber: 1 });
      }
      return unhandled(call);
    });

    await cmdPush('my prompt', {});

    expect(fake.calls[0].url).toBe(`${FAKE_CLOUD_BASE}/api/v1/prompts?name=my%20prompt`);
  });

  it('auto-creates the cloud prompt when lookup returns 404', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'brand-new',
      content: 'New body',
      commitMessage: 'init',
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url.includes('?name=')) {
        return jsonResponse(404, { error: 'not found' });
      }
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts`) {
        return jsonResponse(201, { promptId: 'created-1' });
      }
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/created-1/versions`) {
        return jsonResponse(201, { versionNumber: 1 });
      }
      return unhandled(call);
    });

    await cmdPush('brand-new', {});

    expect(fake.calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `GET ${FAKE_CLOUD_BASE}/api/v1/prompts?name=brand-new`,
      `POST ${FAKE_CLOUD_BASE}/api/v1/prompts`,
      `POST ${FAKE_CLOUD_BASE}/api/v1/prompts/created-1/versions`,
    ]);
    expect(parseRequestBody(fake.calls[1])).toEqual({ name: 'brand-new' });
    expect(plainLogs(capture)).toContain('Created cloud prompt: brand-new (created-1)');
    expect(plainLogs(capture)).toContain('Pushed as cloud v1');
  });

  it('retries the name lookup after a 409 create race', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'racy', content: 'Race body' });
    let lookups = 0;
    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url.includes('?name=')) {
        lookups += 1;
        return lookups === 1 ? jsonResponse(404, { error: 'missing' }) : jsonResponse(200, { promptId: 'race-1' });
      }
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts`) {
        return jsonResponse(409, { error: 'already exists' });
      }
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/race-1/versions`) {
        return jsonResponse(201, { versionNumber: 1 });
      }
      return unhandled(call);
    });

    await cmdPush('racy', {});

    expect(fake.calls).toHaveLength(4);
    expect(lookups).toBe(2);
    expect(process.exitCode).toBeUndefined();
  });

  it('reports lookup 401 as an invalid API key', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'denied', content: 'Body' });
    installFetchFake(() => jsonResponse(401, { error: 'unauthorized' }));

    await cmdPush('denied', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key invalid or expired. Run: gitforprompts auth <api-key>'
    );
  });

  it('reports create 401 as an invalid API key', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'denied-create', content: 'Body' });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') return jsonResponse(404, { error: 'missing' });
      if (call.method === 'POST') return jsonResponse(401, { error: 'unauthorized' });
      return unhandled(call);
    });

    await cmdPush('denied-create', {});

    expect(fake.calls).toHaveLength(2);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key invalid or expired. Run: gitforprompts auth <api-key>'
    );
  });

  it('reports unexpected lookup status with the response body', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'broken', content: 'Body' });
    installFetchFake(() => jsonResponse(500, { error: 'boom' }));

    await cmdPush('broken', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('API error 500: {"error":"boom"}');
  });

  it('reports a failed version push with a non-JSON body', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'flaky', content: 'Body' });
    installFetchFake((call) => {
      if (call.method === 'GET') return jsonResponse(200, { promptId: 'flaky-1' });
      if (call.method === 'POST') return textResponse(502, 'Bad Gateway');
      return unhandled(call);
    });

    await cmdPush('flaky', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Push failed 502: {"raw":"Bad Gateway"}');
  });

  it('reports version push 401 as an invalid API key', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'expired', content: 'Body' });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') return jsonResponse(200, { promptId: 'expired-1' });
      if (call.method === 'POST') return jsonResponse(401, { error: 'unauthorized' });
      return unhandled(call);
    });

    await cmdPush('expired', {});

    expect(fake.calls).toHaveLength(2);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key invalid or expired. Run: gitforprompts auth <api-key>'
    );
  });

  it('requires an API key before making any request', async () => {
    makeProject();
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await cmdPush('anything', {});

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('No API key. Run: gitforprompts auth <api-key>');
  });

  it('reports a missing local prompt', async () => {
    const project = makeProject();
    authenticate(project);
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await cmdPush('ghost', {});

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Prompt "ghost" not found locally. Run: gitforprompts add <name> [content]'
    );
  });

  it('reports a local prompt without versions', async () => {
    const project = makeProject();
    authenticate(project);
    await withAdapter(project.gfpDir, async (adapter) => {
      await adapter.createPrompt({ name: 'nover' });
    });
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await cmdPush('nover', {});

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'No versions found for "nover". Run: gitforprompts add <name> [content]'
    );
  });

  it('rejects a 200 lookup without a prompt id instead of pushing to "undefined"', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'malformed', content: 'Body' });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') return jsonResponse(200, { promptId: null });
      return unhandled(call);
    });

    await cmdPush('malformed', {});

    expect(fake.calls).toHaveLength(1);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Cloud response missing prompt ID');
  });

  it('rejects a 201 create without a prompt id', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'malformed-create', content: 'Body' });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET') return jsonResponse(404, { error: 'missing' });
      if (call.method === 'POST' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts`) {
        return jsonResponse(201, { ok: true });
      }
      return unhandled(call);
    });

    await cmdPush('malformed-create', {});

    expect(fake.calls).toHaveLength(2);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Cloud response missing prompt ID');
  });

  it('reports a failed 409 retry lookup', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, { name: 'retry-fail', content: 'Body' });
    let lookups = 0;
    installFetchFake((call) => {
      if (call.method === 'GET') {
        lookups += 1;
        return lookups === 1 ? jsonResponse(404, { error: 'missing' }) : jsonResponse(500, { error: 'boom' });
      }
      if (call.method === 'POST') return jsonResponse(409, { error: 'exists' });
      return unhandled(call);
    });

    await cmdPush('retry-fail', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'Could not create or find cloud prompt. Try: gitforprompts push retry-fail --cloud-id <id>'
    );
  });

  it('fails with the not-a-project error before any request', async () => {
    const dir = createTempProject('gfp-cli-remote-');
    tempDirs.push(dir.dir);
    stubCwd(dir.dir);
    capture = captureConsole();
    stubProcessExit();
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await expect(cmdPush('anything', {})).rejects.toBeInstanceOf(ProcessExitError);

    expect(fake.calls).toHaveLength(0);
    expect(plainErrors(capture)).toContain(
      'Not a gitforprompts project. Run: gitforprompts init'
    );
  });
});

// ─── pull ────────────────────────────────────────────────────────────────────

describe('pull command', () => {
  it('pulls the latest cloud bundle, creates the local prompt, and caches the id', async () => {
    const project = makeProject();
    authenticate(project);
    const cloudBundle = {
      systemPrompt: 'You greet people.',
      userTemplate: 'Hello {{name}}',
      modelConfig: { provider: 'groq', model: 'llama-3.3-70b-versatile', temperature: 0.5 },
    };
    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts?name=greeter`) {
        return jsonResponse(200, { promptId: 'cloud-9' });
      }
      if (call.method === 'GET' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/cloud-9/latest`) {
        return jsonResponse(200, {
          versionNumber: 3,
          commitMessage: 'from cloud',
          bundle: cloudBundle,
        });
      }
      return unhandled(call);
    });

    await cmdPull('greeter', {});

    expect(fake.calls).toHaveLength(2);
    const latest = fake.calls[1];
    expect(latest.headers['Authorization']).toBe(`Bearer ${API_KEY}`);
    expect(latest.headers['User-Agent']).toBe('gitforprompts-cli/1.0.0');
    expect(latest.headers['Content-Type']).toBeUndefined();
    expect(latest.body).toBeUndefined();

    const out = plainLogs(capture);
    expect(out).toContain('Created local prompt: greeter');
    expect(out).toContain('Pulled cloud v3 → local v1');
    expect(out).toContain('Variables: {{name}}');
    expect(out).toContain('Model: groq/llama-3.3-70b-versatile');
    expect(process.exitCode).toBeUndefined();

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('greeter');
      if (!prompt) throw new Error('greeter was not created');
      expect(prompt.cloudPromptId).toBe('cloud-9');
      const versions = await adapter.listVersions(prompt.id);
      expect(versions).toHaveLength(1);
      expect(versions[0]).toMatchObject({
        versionNumber: 1,
        content: 'Hello {{name}}',
        commitMessage: '[cloud v3] from cloud',
        createdBy: 'cloud',
        variables: ['name'],
      });
      expect(versions[0].bundle?.systemPrompt).toBe('You greet people.');
      expect(versions[0].bundle?.modelConfig.temperature).toBe(0.5);
    });
  });

  it('pulls content-only responses without a bundle', async () => {
    const project = makeProject();
    authenticate(project);
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.includes('?name=')) {
        return jsonResponse(200, { promptId: 'content-1' });
      }
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(200, { versionNumber: 2, content: 'Plain {{topic}}' });
      }
      return unhandled(call);
    });

    await cmdPull('plain', {});

    const out = plainLogs(capture);
    expect(out).toContain('Pulled cloud v2 → local v1');
    expect(out).toContain('Variables: {{topic}}');
    expect(out).not.toContain('Model:');

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('plain');
      if (!prompt) throw new Error('plain was not created');
      const versions = await adapter.listVersions(prompt.id);
      expect(versions[0].content).toBe('Plain {{topic}}');
      expect(versions[0].bundle).toBeNull();
      expect(versions[0].commitMessage).toBe('[cloud v2]');
    });
  });

  it('uses the cached cloud prompt id instead of a name lookup', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'cached',
      content: 'Local body',
      cloudPromptId: 'cached-1',
    });
    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/cached-1/latest`) {
        return jsonResponse(200, { versionNumber: 7, content: 'Cloud body' });
      }
      return unhandled(call);
    });

    await cmdPull('cached', {});

    expect(fake.calls).toHaveLength(1);
    expect(plainLogs(capture)).toContain('Pulled cloud v7 → local v2');
  });

  it('honors --cloud-id without a name lookup', async () => {
    const project = makeProject();
    authenticate(project);
    const fake = installFetchFake((call) => {
      if (call.method === 'GET' && call.url === `${FAKE_CLOUD_BASE}/api/v1/prompts/manual-7/latest`) {
        return jsonResponse(200, { versionNumber: 1, content: 'Manual cloud body' });
      }
      return unhandled(call);
    });

    await cmdPull('anything', { cloudId: 'manual-7' });

    expect(fake.calls).toHaveLength(1);
    expect(plainLogs(capture)).toContain('Pulled cloud v1 → local v1');
  });

  it('appends a new local version on each pull', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'twice',
      content: 'Local body',
      cloudPromptId: 'twice-1',
    });
    installFetchFake(() => jsonResponse(200, { versionNumber: 4, content: 'Cloud body' }));

    await cmdPull('twice', {});
    await cmdPull('twice', {});

    await withAdapter(project.gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('twice');
      if (!prompt) throw new Error('twice was not found');
      const versions = await adapter.listVersions(prompt.id);
      expect(versions.map((v) => v.versionNumber)).toEqual([3, 2, 1]);
      expect(versions[0].commitMessage).toBe('[cloud v4]');
      expect(versions[1].commitMessage).toBe('[cloud v4]');
    });
  });

  it('reports a 404 lookup with --cloud-id guidance', async () => {
    const project = makeProject();
    authenticate(project);
    const fake = installFetchFake(() => jsonResponse(404, { error: 'missing' }));

    await cmdPull('missing', {});

    expect(fake.calls).toHaveLength(1);
    expect(process.exitCode).toBe(1);
    const errors = plainErrors(capture);
    expect(errors).toContain('Prompt "missing" not found in cloud.');
    expect(errors).toContain('Check the dashboard or provide the cloud prompt ID directly:');
    expect(errors).toContain(
      'gitforprompts pull missing --cloud-id <your-cloud-prompt-id>'
    );
  });

  it('reports lookup 401 as an invalid API key', async () => {
    const project = makeProject();
    authenticate(project);
    installFetchFake(() => jsonResponse(401, { error: 'unauthorized' }));

    await cmdPull('denied', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key invalid or expired. Run: gitforprompts auth <api-key>'
    );
  });

  it('reports unexpected lookup status with the response body', async () => {
    const project = makeProject();
    authenticate(project);
    installFetchFake(() => jsonResponse(500, { error: 'boom' }));

    await cmdPull('broken', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('API error 500: {"error":"boom"}');
  });

  it('reports latest 401 as an invalid API key', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'denied-latest',
      content: 'Body',
      cloudPromptId: 'latest-401',
    });
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(401, { error: 'unauthorized' });
      }
      return unhandled(call);
    });

    await cmdPull('denied-latest', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain(
      'API key invalid or expired. Run: gitforprompts auth <api-key>'
    );
  });

  it('reports a cloud prompt without versions', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'empty-cloud',
      content: 'Body',
      cloudPromptId: 'latest-404',
    });
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(404, { error: 'no versions' });
      }
      return unhandled(call);
    });

    await cmdPull('empty-cloud', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Cloud prompt has no versions yet.');
  });

  it('reports a failed latest fetch with the response body', async () => {
    const project = makeProject();
    authenticate(project);
    await seedLocalPrompt(project.gfpDir, {
      name: 'flaky-latest',
      content: 'Body',
      cloudPromptId: 'latest-500',
    });
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(500, { error: 'boom' });
      }
      return unhandled(call);
    });

    await cmdPull('flaky-latest', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Pull failed 500: {"error":"boom"}');
  });

  it('rejects a 200 latest response without content instead of crashing', async () => {
    const project = makeProject();
    authenticate(project);
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.includes('?name=')) {
        return jsonResponse(200, { promptId: 'empty-1' });
      }
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(200, { versionNumber: 5 });
      }
      return unhandled(call);
    });

    await cmdPull('empty-response', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Cloud response missing prompt content');
  });

  it('rejects a malformed bundle in the cloud response', async () => {
    const project = makeProject();
    authenticate(project);
    installFetchFake((call) => {
      if (call.method === 'GET' && call.url.includes('?name=')) {
        return jsonResponse(200, { promptId: 'bad-bundle-1' });
      }
      if (call.method === 'GET' && call.url.endsWith('/latest')) {
        return jsonResponse(200, {
          versionNumber: 1,
          bundle: { userTemplate: '' },
        });
      }
      return unhandled(call);
    });

    await cmdPull('bad-bundle', {});

    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('Invalid bundle in cloud response');
  });

  it('requires an API key before making any request', async () => {
    makeProject();
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await cmdPull('anything', {});

    expect(fake.calls).toHaveLength(0);
    expect(process.exitCode).toBe(1);
    expect(plainErrors(capture)).toContain('No API key. Run: gitforprompts auth <api-key>');
  });

  it('fails with the not-a-project error before any request', async () => {
    const dir = createTempProject('gfp-cli-remote-');
    tempDirs.push(dir.dir);
    stubCwd(dir.dir);
    capture = captureConsole();
    stubProcessExit();
    const fake = installFetchFake(() => unhandled({ method: 'ANY', url: 'ANY' }));

    await expect(cmdPull('anything', {})).rejects.toBeInstanceOf(ProcessExitError);

    expect(fake.calls).toHaveLength(0);
    expect(plainErrors(capture)).toContain(
      'Not a gitforprompts project. Run: gitforprompts init'
    );
  });
});
