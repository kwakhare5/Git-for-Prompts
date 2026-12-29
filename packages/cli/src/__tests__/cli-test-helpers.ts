import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { vi } from 'vitest';
import { DEFAULT_GROQ_EXECUTION_MODEL, type NewAttemptInput } from '@gfp/core';
import { getDbPath, initGfpDir } from '../config.js';
import { createSqliteAdapter, type SqliteStorageAdapter } from '../db/sqlite.js';

export interface TempProject {
  dir: string;
  gfpDir: string;
}

export function createTempProject(prefix: string = 'gfp-cli-'): TempProject {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, gfpDir: join(dir, '.gitforprompts') };
}

export function cleanupTempDirs(dirs: string[]): void {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
    }
  }
}

export class ProcessExitError extends Error {
  constructor(readonly code: number) {
    super(`process.exit(${code})`);
    this.name = 'ProcessExitError';
  }
}

export function stubProcessExit() {
  return vi.spyOn(process, 'exit').mockImplementation(((code?: string | number | null) => {
    throw new ProcessExitError(typeof code === 'number' ? code : 0);
  }) as never);
}

export function stubCwd(dir: string) {
  return vi.spyOn(process, 'cwd').mockReturnValue(dir);
}

export interface ConsoleCapture {
  logs: string[];
  errors: string[];
}

export function captureConsole(): ConsoleCapture {
  const capture: ConsoleCapture = { logs: [], errors: [] };
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
    capture.logs.push(args.map((arg) => String(arg)).join(' '));
  });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    capture.errors.push(args.map((arg) => String(arg)).join(' '));
  });
  return capture;
}

export function stripAnsi(value: string): string {
  return value.replace(/\x1b\[[0-9;]*m/g, '');
}

export function plainLogs(capture: ConsoleCapture): string {
  return stripAnsi(capture.logs.join('\n'));
}

export function plainErrors(capture: ConsoleCapture): string {
  return stripAnsi(capture.errors.join('\n'));
}

export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
}

export type FetchHandler = (call: FetchCall, index: number) => Response | Promise<Response>;

export interface FetchFake {
  calls: FetchCall[];
}

function normalizeHeaders(init?: RequestInit): Record<string, string> {
  const headers = init?.headers;
  if (!headers) return {};
  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return { ...headers } as Record<string, string>;
}

export function installFetchFake(
  handler: FetchHandler,
  allowedPrefixes: string[] = []
): FetchFake {
  const calls: FetchCall[] = [];

  const fakeFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!allowedPrefixes.some((allowed) => url.startsWith(allowed))) {
      throw new Error(`Unexpected network request in test: ${url}`);
    }
    const call: FetchCall = {
      url,
      method: (init?.method ?? 'GET').toUpperCase(),
      headers: normalizeHeaders(init),
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(call);
    return handler(call, calls.length - 1);
  };

  vi.stubGlobal('fetch', fakeFetch);
  return { calls };
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function parseRequestBody(call: FetchCall): Record<string, unknown> {
  if (typeof call.body !== 'string') {
    throw new Error(`Expected a JSON string body for ${call.method} ${call.url}`);
  }
  return JSON.parse(call.body) as Record<string, unknown>;
}

export function readConfigFile(gfpDir: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(gfpDir, 'config.json'), 'utf8')) as Record<string, unknown>;
}

export async function withAdapter<T>(
  gfpDir: string,
  fn: (adapter: SqliteStorageAdapter) => Promise<T>
): Promise<T> {
  const adapter = await createSqliteAdapter(getDbPath(gfpDir), 'write');
  try {
    return await fn(adapter);
  } finally {
    adapter.close();
  }
}

export function setupEvalProject(
  tempDirs: string[],
  prefix?: string
): { project: TempProject; capture: ConsoleCapture } {
  const project = createTempProject(prefix);
  tempDirs.push(project.dir);
  stubCwd(project.dir);
  initGfpDir(project.dir);
  return { project, capture: captureConsole() };
}

export function makeChatCompletion(
  content: string,
  model: string,
  usage?: { prompt_tokens?: number; completion_tokens?: number }
) {
  return {
    id: 'chatcmpl-test',
    model,
    choices: [{ index: 0, message: { role: 'assistant', content } }],
    ...(usage !== undefined ? { usage } : {}),
  };
}

export function makeAttemptInput(
  versionId: string,
  testCaseId: string,
  runNumber: number,
  status: 'pass' | 'fail' | 'error',
  overrides: Partial<NewAttemptInput> = {}
): NewAttemptInput {
  return {
    versionId,
    testCaseId,
    runNumber,
    status,
    actualOutput: status === 'error' ? null : `output-${status}-${runNumber}`,
    judgeReason: status === 'error' ? null : `reason-${status}`,
    errorMessage: status === 'error' ? 'boom' : null,
    execModel: `groq/${DEFAULT_GROQ_EXECUTION_MODEL}`,
    judgeModel: `groq/${DEFAULT_GROQ_EXECUTION_MODEL}`,
    execTokensIn: 10,
    execTokensOut: 5,
    judgeTokensIn: 20,
    judgeTokensOut: 4,
    execDurationMs: 50,
    judgeDurationMs: 40,
    ...overrides,
  };
}
