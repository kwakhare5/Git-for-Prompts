import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { renameSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { cleanupTempDirs, createTempProject, withAdapter } from './cli-test-helpers.js';

const entry = fileURLToPath(new URL('../index.ts', import.meta.url));
const tsx = import.meta.resolve('tsx');

function launch(cwd: string, ...args: string[]) {
  const child = spawn(process.execPath, ['--import', tsx, entry, ...args], {
    cwd,
    env: { ...process.env, NODE_OPTIONS: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', (chunk: string) => { stdout += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => { stderr += chunk; });
  const done = new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code) => resolve({ code, stdout, stderr }));
  });
  return { child, done };
}

async function succeeds(cwd: string, ...args: string[]) {
  const result = await launch(cwd, ...args).done;
  expect(result.code, result.stderr).toBe(0);
  return result.stdout;
}

it('identifies an abandoned lock attached to an unrelated live PID', async () => {
  const { dir, gfpDir } = createTempProject('gfp-cli-reused-pid-');
  try {
    await succeeds(dir, 'init');
    // Simulate PID reuse by attaching an abandoned marker to this test process.
    const marker = join(gfpDir, `bundles.db.writer-${process.pid}-${randomUUID()}.lock`);
    writeFileSync(marker, '', { flag: 'wx' });

    const blocked = await launch(dir, 'add', 'example', 'first').done;
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain(`Lock marker: ${marker}`);

    renameSync(marker, `${marker}.abandoned`);
    await succeeds(dir, 'add', 'example', 'first');
    expect(await succeeds(dir, 'history', 'example')).toContain('1 version(s)');
  } finally {
    cleanupTempDirs([dir]);
  }
}, 10_000);

it.each(['finish', 'kill'] as const)('protects local history when a paused push would %s', async (ending) => {
  const { dir, gfpDir } = createTempProject('gfp-cli-writers-');
  let receivePush!: (response: ServerResponse) => void;
  const pushReached = new Promise<ServerResponse>((resolve) => { receivePush = resolve; });
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/v1/prompts/cloud/versions') {
      req.resume();
      receivePush(res);
    } else if (req.method === 'GET' && req.url === '/api/v1/prompts/cloud/latest') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ content: 'from cloud', versionNumber: 3 }));
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  let push: ReturnType<typeof launch> | undefined;

  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a loopback port');
    await succeeds(dir, 'init');
    await succeeds(dir, 'auth', 'gfp_live_test', '--url', `http://127.0.0.1:${address.port}`);
    await succeeds(dir, 'add', 'example', 'first', '-m', 'original version');
    const [originalAttempt] = await withAdapter(gfpDir, async (adapter) => {
      const prompt = await adapter.getPromptByName('example');
      if (!prompt?.currentVersionId) throw new Error('Expected the original version');
      const testCase = await adapter.createTestCase({
        promptId: prompt.id,
        name: 'example case',
        inputText: 'hello',
        expectedCriteria: 'responds with a greeting',
      });
      return adapter.insertAttempts([{
        versionId: prompt.currentVersionId,
        testCaseId: testCase.id,
        runNumber: 1,
        status: 'pass',
        actualOutput: 'Hello!',
        judgeReason: 'Greeted the user',
        errorMessage: null,
        execModel: 'fixture/exec',
        judgeModel: 'fixture/judge',
        execTokensIn: null,
        execTokensOut: null,
        judgeTokensIn: null,
        judgeTokensOut: null,
        execDurationMs: null,
        judgeDurationMs: null,
      }]);
    });

    push = launch(dir, 'push', 'example', '--cloud-id', 'cloud');
    const response = await Promise.race([
      pushReached,
      push.done.then((result) => { throw new Error(`Push exited early: ${result.stderr}`); }),
    ]);
    expect(await succeeds(dir, 'history', 'example')).toContain('original version');
    const competing = await launch(dir, 'add', 'example', 'second', '-m', 'competing version').done;

    if (ending === 'finish') {
      response.writeHead(201, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ versionNumber: 2 }));
      expect((await push.done).code).toBe(0);
      const history = await succeeds(dir, 'history', 'example');
      if (competing.code === 0) {
        // A reported successful add must never disappear when the paused push saves.
        expect(history).toContain('competing version');
      }
    } else {
      push.child.kill('SIGKILL');
      expect((await push.done).code).toBeNull();
    }

    expect(competing.code).toBe(1);
    expect(competing.stderr).toContain(`writer lock for PID ${push.child.pid}`);
    expect(competing.stderr).toContain(`bundles.db.writer-${push.child.pid}-`);
    await succeeds(dir, 'add', 'example', 'retry', '-m', 'retried version');
    await succeeds(dir, 'pull', 'example', '--cloud-id', 'cloud');
    const history = await succeeds(dir, 'history', 'example');
    expect(history).toContain('3 version(s)');
    expect(history).toContain('original version');
    expect(history).toContain('retried version');
    expect(history).toContain('[cloud v3]');
    await withAdapter(gfpDir, async (adapter) => {
      expect(await adapter.listAttempts(originalAttempt.versionId)).toEqual([originalAttempt]);
    });
  } finally {
    if (push) {
      push.child.kill();
      await push.done;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanupTempDirs([dir]);
  }
}, 20_000);
