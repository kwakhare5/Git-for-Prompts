/**
 * Shared helpers for gitforprompts CLI command tests.
 *
 * Everything here is a test boundary: temp directories, a mocked
 * process.cwd/console/process.exit, and a fake global fetch that refuses
 * any URL outside an explicit allowlist. The real SQLite adapter is used.
 */

import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { vi } from 'vitest';
import type { PromptBundle } from '@gfp/core';
import { getDbPath } from '../config.js';
import { createSqliteAdapter, type SqliteStorageAdapter } from '../db/sqlite.js';

// ─── Temp projects ───────────────────────────────────────────────────────────

export interface TempProject {
  dir: string;
  gfpDir: string;
}

export function createTempProject(prefix: string = 'gfp-cli-'): TempProject {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return { dir, gfpDir: join(dir, '.gitforprompts') };
}

/**
 * Remove temp dirs after the suite. Best-effort because Windows can briefly
 * hold sql.js handles after close.
 */
export function cleanupTempDirs(dirs: string[]): void {
  for (const dir of dirs) {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // Leftover temp dirs are harmless; do not fail the suite on cleanup.
    }
  }
}

// ─── process.exit / cwd / console ────────────────────────────────────────────

export class ProcessExitError extends Error {
  constructor(readonly code: number) {
    super(`process.exit(${code})`);
    this.name = 'ProcessExitError';
  }
}

/** Make process.exit throw instead of killing the test worker. */
export function stubProcessExit() {
  return vi.spyOn(process, 'exit').mockImplementation(((code?: string | number | null) => {
    throw new ProcessExitError(typeof code === 'number' ? code : 0);
  }) as never);
}

/** Point config's project-root discovery at the temp dir without chdir. */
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

/** Joined, ANSI-free stdout. */
export function plainLogs(capture: ConsoleCapture): string {
  return stripAnsi(capture.logs.join('\n'));
}

/** Joined, ANSI-free stderr. */
export function plainErrors(capture: ConsoleCapture): string {
  return stripAnsi(capture.errors.join('\n'));
}

// ─── Fake fetch boundary ─────────────────────────────────────────────────────

export const FAKE_CLOUD_BASE = 'https://cloud.gfp-fake.test';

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

/**
 * Replace global fetch. Any URL that does not start with one of
 * allowedPrefixes throws, so a test can never reach the real network.
 */
export function installFetchFake(
  handler: FetchHandler,
  allowedPrefixes: string[] = [FAKE_CLOUD_BASE]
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

export function textResponse(status: number, body: string): Response {
  return new Response(body, { status, headers: { 'content-type': 'text/html' } });
}

export function parseRequestBody(call: FetchCall): Record<string, unknown> {
  if (typeof call.body !== 'string') {
    throw new Error(`Expected a JSON string body for ${call.method} ${call.url}`);
  }
  return JSON.parse(call.body) as Record<string, unknown>;
}

// ─── Config / database convenience ──────────────────────────────────────────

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

export interface SeedPromptOptions {
  name: string;
  content: string;
  bundle?: PromptBundle | null;
  commitMessage?: string | null;
  variables?: string[];
  cloudPromptId?: string;
}

export async function seedLocalPrompt(
  gfpDir: string,
  options: SeedPromptOptions
): Promise<{ promptId: string; versionId: string }> {
  return withAdapter(gfpDir, async (adapter) => {
    const prompt = await adapter.createPrompt({ name: options.name });
    const version = await adapter.insertVersion({
      promptId: prompt.id,
      content: options.content,
      bundle: options.bundle ?? null,
      commitMessage: options.commitMessage ?? null,
      variables: options.variables ?? [],
    });
    if (options.cloudPromptId) {
      adapter.setCloudPromptId(prompt.id, options.cloudPromptId);
    }
    return { promptId: prompt.id, versionId: version.id };
  });
}
