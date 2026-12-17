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
  return launchWithEnv(cwd, {}, ...args);
}

function launchWithEnv(cwd: string, extraEnv: Record<string, string>, ...args: string[]) {
  const child = spawn(process.execPath, ['--import', tsx, entry, ...args], {
    cwd,
    env: { ...process.env, ...extraEnv, NODE_OPTIONS: '' },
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

it.each(['finish', 'kill'] as const)('protects local history when a paused run would %s', async (ending) => {
  const { dir, gfpDir } = createTempProject('gfp-cli-writers-');
  let receiveExec!: (response: ServerResponse) => void;
  const runReached = new Promise<ServerResponse>((resolve) => { receiveExec = resolve; });
  let chatCalls = 0;
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      req.resume();
      chatCalls += 1;
      if (chatCalls === 1) {
        receiveExec(res);
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          model: 'test-ollama',
          choices: [{ index: 0, message: { role: 'assistant', content: '{"passed":true,"reason":"ok"}' } }],
        }));
      }
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  let runProc: ReturnType<typeof launch> | undefined;

  try {
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a loopback port');
    await succeeds(dir, 'init');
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

    runProc = launchWithEnv(
      dir,
      { OLLAMA_BASE_URL: `http://127.0.0.1:${address.port}` },
      'run',
      'example',
      '-n',
      '1',
      '--fresh',
      '--provider',
      'ollama',
      '--model',
      'test-ollama'
    );
    const response = await Promise.race([
      runReached,
      runProc.done.then((result) => { throw new Error(`Run exited early: ${result.stderr}`); }),
    ]);
    expect(await succeeds(dir, 'history', 'example')).toContain('original version');
    const competing = await launch(dir, 'add', 'example', 'second', '-m', 'competing version').done;

    if (ending === 'finish') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({
        model: 'test-ollama',
        choices: [{ index: 0, message: { role: 'assistant', content: 'Hello there!' } }],
      }));
      expect((await runProc.done).code).toBe(0);
    } else {
      runProc.child.kill('SIGKILL');
      expect((await runProc.done).code).toBeNull();
    }

    expect(competing.code).toBe(1);
    expect(competing.stderr).toContain(`writer lock for PID ${runProc.child.pid}`);
    expect(competing.stderr).toContain(`bundles.db.writer-${runProc.child.pid}-`);
    await succeeds(dir, 'add', 'example', 'retry', '-m', 'retried version');
    const history = await succeeds(dir, 'history', 'example');
    expect(history).toContain('2 version(s)');
    expect(history).toContain('original version');
    expect(history).toContain('retried version');
    await withAdapter(gfpDir, async (adapter) => {
      const attempts = await adapter.listAttempts(originalAttempt.versionId);
      expect(attempts).toContainEqual(originalAttempt);
      expect(attempts).toHaveLength(ending === 'finish' ? 2 : 1);
    });
  } finally {
    if (runProc) {
      runProc.child.kill();
      await runProc.done;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    cleanupTempDirs([dir]);
  }
}, 20_000);
