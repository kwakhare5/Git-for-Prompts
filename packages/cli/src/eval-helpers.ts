import {
  DEFAULT_RUNS_PER_CASE,
  executeAttemptBackfill,
  modelIdentity,
  type Attempt,
  type AttemptBackfillPlan,
  type CompareVerdict,
  type EvaluationQuota,
  type Prompt,
  type TestCase,
  type TestSplit,
  type Version,
  type WordDiffSegment,
} from '@gfp/core';
import type { SqliteStorageAdapter } from './db/sqlite.js';
import {
  assertProviderCredentials,
  type ResolvedEvalProviders,
} from './providers.js';

export function parseSplitFlag(raw?: string): TestSplit | null {
  if (raw === undefined) return 'dev';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'dev') return 'dev';
  if (normalized === 'held-out' || normalized === 'held_out') return 'held_out';
  return null;
}

export function parsePositiveIntFlag(
  raw: string | number | undefined,
  defaultValue?: number
): number | null {
  if (raw === undefined) return defaultValue ?? null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isInteger(num) || num < 1) return null;
  return num;
}

export function parseVersionFlag(raw: string | number): number | null {
  const cleaned = String(raw).trim().replace(/^v/i, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 10);
  return num >= 1 ? num : null;
}

export function parseEvalRunFlags(options: {
  runs?: string | number;
  concurrency?: string | number;
}): { runsPerCase: number; concurrency: number | undefined } | null {
  const runsPerCase = parsePositiveIntFlag(options.runs, DEFAULT_RUNS_PER_CASE);
  if (runsPerCase === null) {
    console.error('\x1b[31mError:\x1b[0m --runs must be a positive integer.');
    process.exitCode = 1;
    return null;
  }

  let concurrency: number | undefined;
  if (options.concurrency !== undefined) {
    const parsedConcurrency = parsePositiveIntFlag(options.concurrency);
    if (parsedConcurrency === null) {
      console.error('\x1b[31mError:\x1b[0m --concurrency must be a positive integer.');
      process.exitCode = 1;
      return null;
    }
    concurrency = parsedConcurrency;
  }

  return { runsPerCase, concurrency };
}

export async function requirePromptByName(
  adapter: SqliteStorageAdapter,
  name: string
): Promise<Prompt | null> {
  const prompt = await adapter.getPromptByName(name);
  if (!prompt) {
    console.error(
      `\x1b[31mError:\x1b[0m Prompt "${name}" not found. Run: gitforprompts add ${name} [content]`
    );
    process.exitCode = 1;
    return null;
  }
  return prompt;
}

export function formatSplitLabel(split: TestSplit): string {
  return split === 'held_out' ? 'held-out' : 'dev';
}

export function formatSignedPoints(value: number): string {
  const normalized = Math.abs(value) < 0.05 ? 0 : value;
  const sign = normalized > 0 ? '+' : '';
  return `${sign}${normalized.toFixed(1)}`;
}

export function formatVerdictText(verdict: CompareVerdict): string {
  return verdict === 'CANT_TELL' ? "CAN'T TELL" : verdict;
}

export function renderWordDiff(segments: WordDiffSegment[]): string {
  return segments
    .map((seg) => {
      if (seg.type === 'added') return `\x1b[32m{+${seg.value}+}\x1b[0m`;
      if (seg.type === 'removed') return `\x1b[31m[-${seg.value}-]\x1b[0m`;
      return seg.value;
    })
    .join('');
}

export function printHeldOutWarning(promptName: string, totalRuns: number): void {
  console.log(
    `\x1b[33mWarning:\x1b[0m final tests for "${promptName}" ran ${totalRuns} times — results may skew.`
  );
}

export function printEvalPlan(
  resolved: ResolvedEvalProviders,
  newRuns: number,
  upperBound = false
): void {
  const { exec, judge } = resolved.models;
  console.log(`Exec: ${modelIdentity(exec)} · Judge: ${modelIdentity(judge)}`);
  const label = upperBound ? 'New model calls (upper bound)' : 'Estimated new model calls';
  console.log(`${label}: ${newRuns} execution + ${newRuns} judge (before retries)`);
}

export function printRemainingRuns(remaining: number, quotaError?: string): void {
  if (remaining === 0) return;
  console.log(
    `${quotaError ? `${quotaError} · ` : ''}${remaining} attempt(s) remaining; estimated resume calls: ${remaining} execution + ${remaining} judge.`
  );
  if (quotaError) process.exitCode = 1;
}

export async function runPlannedVersionAttempts(params: {
  adapter: SqliteStorageAdapter;
  version: Version;
  plan: AttemptBackfillPlan<TestCase, Attempt>;
  resolved: ResolvedEvalProviders;
  concurrency?: number;
  quota?: EvaluationQuota;
}) {
  const { adapter, version, plan, resolved, concurrency, quota } = params;
  if (plan.totalRuns > 0 && !quota?.error) {
    assertProviderCredentials(resolved.execSpec, 'execution');
    assertProviderCredentials(resolved.judgeSpec, 'judge');
  }

  return executeAttemptBackfill(
    plan,
    {
      versionId: version.id,
      bundle: version.bundle,
      concurrency,
      execProvider: resolved.execProvider,
      judgeProvider: resolved.judgeProvider,
      models: resolved.models,
      quota,
    },
    async (attempt) => {
      const [saved] = await adapter.insertAttempts([attempt]);
      return saved;
    }
  );
}
