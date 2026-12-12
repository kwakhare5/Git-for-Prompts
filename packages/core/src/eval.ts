/**
 * Eval — provider contract, prompt rendering, F0 error-isolated judge,
 * F1 repeat evaluation runner, F3 order-swap judge prompt, and F6 cost/duration summaries.
 *
 * Pure TypeScript engine with zero framework or DB dependencies.
 */

import { z } from 'zod/v4';
import {
  DEFAULT_MAX_CONCURRENT_TESTS,
  modelIdentity,
  type EvalModelConfig,
  type ModelEndpoint,
} from './ai-config.js';
import { ProviderDailyQuotaError, type EvaluationQuota } from './provider-client.js';
import type { PromptBundle } from './bundle.js';
import type { AttemptStatus, NewAttemptInput, TestCase } from './storage.js';
import { extractVariables, interpolateBundle, interpolateVariables } from './variables.js';

// ─── Constants ───────────────────────────────────────────────────────────────

export const DEFAULT_RUNS_PER_CASE = 5;
export const UNRELIABLE_ERROR_RATE_THRESHOLD = 0.1;

// ─── Provider Contract (F1, F6, 5a) ──────────────────────────────────────────

export type AIResponse = {
  text: string;
  model: string;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
};

export type AIExecuteParams = {
  systemPrompt?: string | null;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  responseFormat?: PromptBundle['responseFormat'];
  tools?: PromptBundle['tools'];
};

export type AIProvider = {
  generate(params: AIExecuteParams, quota?: EvaluationQuota): Promise<AIResponse>;
};

// ─── Prompt Rendering ────────────────────────────────────────────────────────

export type RenderPromptInput = {
  bundle?: PromptBundle | null;
  content?: string | null;
  inputText: string;
};

export type RenderedPrompt = AIExecuteParams;

function buildInterpolationValues(inputText: string): Record<string, string> {
  const values: Record<string, string> = {
    input: inputText,
    inputText,
  };

  const trimmed = inputText.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [key, val] of Object.entries(parsed)) {
          if (typeof val === 'string' && !Object.hasOwn(values, key)) {
            values[key] = val;
          }
        }
      }
    } catch {
      // Non-JSON inputText falls back to raw {{input}} / {{inputText}} only.
    }
  }

  return values;
}

/**
 * Render a PromptBundle or plain content string for a test case input.
 *
 * Interpolates {{input}}, {{inputText}}, and any top-level string keys when
 * inputText is a JSON object. If userPrompt had no {{...}} placeholders
 * replaced from inputText, appends `\n\n${inputText}` (or uses `inputText`
 * directly when empty) so the test input always reaches the model.
 */
export function renderPromptForCase(input: RenderPromptInput): RenderedPrompt {
  const { bundle, content, inputText } = input;
  const values = buildInterpolationValues(inputText);

  const rawUserTemplate = bundle ? bundle.userTemplate : (content ?? '');
  const hadInputPlaceholder = extractVariables(rawUserTemplate).some((name) =>
    Object.hasOwn(values, name)
  );

  let systemPrompt: string | null;
  let userPrompt: string;

  if (bundle) {
    const interpolated = interpolateBundle(bundle, values);
    systemPrompt = interpolated.systemPrompt ?? null;
    userPrompt = interpolated.userTemplate;
  } else {
    systemPrompt = null;
    userPrompt = interpolateVariables(rawUserTemplate, values);
  }

  if (!hadInputPlaceholder) {
    if (userPrompt.length === 0) {
      userPrompt = inputText;
    } else if (inputText.length > 0) {
      userPrompt = `${userPrompt}\n\n${inputText}`;
    }
  }

  if (bundle) {
    return {
      systemPrompt,
      userPrompt,
      temperature: bundle.modelConfig.temperature,
      maxTokens: bundle.modelConfig.maxTokens,
      topP: bundle.modelConfig.topP,
      responseFormat: bundle.responseFormat,
      tools: bundle.tools,
    };
  }

  return {
    systemPrompt,
    userPrompt,
  };
}

// ─── Judge Prompt, Verdict Parsing & F0 Error Isolation ──────────────────────

export const judgeVerdictSchema = z.object({
  passed: z.boolean(),
  reason: z.string(),
});

export type ParsedJudgeVerdict =
  | { ok: true; passed: boolean; reason: string }
  | { ok: false; error: string };

function stripMarkdownCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:[a-zA-Z0-9_-]+)?\s*\r?\n?([\s\S]*?)\r?\n?```\s*$/.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

/**
 * Parse and strictly validate a judge model's JSON verdict.
 * Any malformed JSON or Zod validation failure returns `{ ok: false, error }` — never `fail`.
 */
export function parseJudgeVerdict(raw: string): ParsedJudgeVerdict {
  const cleaned = stripMarkdownCodeFences(raw);
  if (!cleaned) {
    return { ok: false, error: 'Judge returned an empty response' };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch (err) {
    return {
      ok: false,
      error: `Judge returned malformed JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const validated = judgeVerdictSchema.safeParse(parsedJson);
  if (!validated.success) {
    const issues = validated.error.issues
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    return {
      ok: false,
      error: `Judge response failed schema validation: ${issues}`,
    };
  }

  return {
    ok: true,
    passed: validated.data.passed,
    reason: validated.data.reason,
  };
}

export type BuildJudgePromptParams = {
  inputText: string;
  actualOutput: string;
  expectedCriteria: string;
  criteriaFirst?: boolean;
};

export type JudgePrompt = {
  systemPrompt: string;
  userPrompt: string;
};

/**
 * Build the judge prompt.
 * - Normal (`criteriaFirst: false`, default): Input -> Actual Output -> Evaluation Criteria.
 * - Order-swap (`criteriaFirst: true`, F3): Input -> Evaluation Criteria -> Actual Output.
 */
export function buildJudgePrompt(params: BuildJudgePromptParams): JudgePrompt {
  const { inputText, actualOutput, expectedCriteria, criteriaFirst = false } = params;

  const systemPrompt = [
    'You are an impartial prompt evaluation judge.',
    'Determine whether the Actual Output satisfies the Evaluation Criteria for the given Input.',
    'Output ONLY valid JSON matching: { "passed": boolean, "reason": string }',
    'Do not include markdown code fences or extra text.',
  ].join('\n');

  const inputSection = `## Input\n${inputText}`;
  const outputSection = `## Actual Output\n${actualOutput}`;
  const criteriaSection = `## Evaluation Criteria\n${expectedCriteria}`;

  const orderedSections = criteriaFirst
    ? [inputSection, criteriaSection, outputSection]
    : [inputSection, outputSection, criteriaSection];

  const userPrompt = [
    ...orderedSections,
    'Respond with valid JSON: { "passed": boolean, "reason": string }',
  ].join('\n\n');

  return { systemPrompt, userPrompt };
}

export type EvaluateWithJudgeParams = {
  inputText: string;
  actualOutput: string;
  expectedCriteria: string;
  judgeProvider: AIProvider;
  criteriaFirst?: boolean;
  expectedJudge?: ModelEndpoint;
  quota?: EvaluationQuota;
};

export type JudgeEvaluationResult = {
  status: AttemptStatus;
  reason: string | null;
  errorMessage: string | null;
  judgeModel: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
};

/**
 * Evaluate a model output using an AI judge with strict F0 error isolation.
 * Provider errors and invalid/malformed judge outputs always become `status: 'error'`, never `'fail'`.
 */
export async function evaluateWithJudge(
  params: EvaluateWithJudgeParams
): Promise<JudgeEvaluationResult> {
  const { inputText, actualOutput, expectedCriteria, judgeProvider, criteriaFirst = false, quota } = params;
  const prompt = buildJudgePrompt({
    inputText,
    actualOutput,
    expectedCriteria,
    criteriaFirst,
  });

  const startedAt = Date.now();
  let response: AIResponse;

  try {
    if (quota?.error) throw quota.error;
    response = await judgeProvider.generate({
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt,
      temperature: 0,
    }, quota);
  } catch (err) {
    if (quota && err instanceof ProviderDailyQuotaError) quota.error ??= err;
    return {
      status: 'error',
      reason: null,
      errorMessage: err instanceof Error ? err.message : String(err),
      judgeModel: null,
      tokensIn: null,
      tokensOut: null,
      durationMs: Math.max(0, Date.now() - startedAt),
    };
  }

  const expectedJudge = params.expectedJudge;
  const wrongModel = expectedJudge &&
    modelIdentity({ ...expectedJudge, model: response.model }) !== modelIdentity(expectedJudge);
  const verdict: ParsedJudgeVerdict = wrongModel
    ? {
        ok: false,
        error: `Judge provider returned "${response.model}" instead of "${expectedJudge.model}".`,
      }
    : parseJudgeVerdict(response.text);
  if (!verdict.ok) {
    return {
      status: 'error',
      reason: null,
      errorMessage: verdict.error,
      judgeModel: response.model,
      tokensIn: response.tokensIn,
      tokensOut: response.tokensOut,
      durationMs: response.durationMs,
    };
  }

  return {
    status: verdict.passed ? 'pass' : 'fail',
    reason: verdict.reason,
    errorMessage: null,
    judgeModel: response.model,
    tokensIn: response.tokensIn,
    tokensOut: response.tokensOut,
    durationMs: response.durationMs,
  };
}

export async function evaluateJudgeCalibrationItem(
  params: Omit<EvaluateWithJudgeParams, 'criteriaFirst'> & {
    expectedJudge: ModelEndpoint;
    quota: EvaluationQuota;
    signal?: AbortSignal;
  }
) {
  async function evaluate(criteriaFirst: boolean) {
    params.signal?.throwIfAborted();
    const result = await evaluateWithJudge({ ...params, criteriaFirst });
    if (params.quota.error) throw params.quota.error;
    return result;
  }

  const normal = await evaluate(false);
  const orderSwap = await evaluate(true);
  const repeat = await evaluate(false);
  params.signal?.throwIfAborted();
  return { normal, orderSwap, repeat };
}

// ─── Repeat Eval Runner & Summary (F0, F1, F6) ──────────────────────────────

export type EvalTestCase = Pick<TestCase, 'id' | 'name' | 'inputText' | 'expectedCriteria'>;

export type RunEvaluationOptions = {
  versionId: string;
  bundle?: PromptBundle | null;
  content?: string | null;
  testCases: EvalTestCase[];
  runsPerCase?: number;
  runNumberOffsets?: ReadonlyMap<string, number>;
  concurrency?: number;
  execProvider: AIProvider;
  judgeProvider?: AIProvider;
  models?: EvalModelConfig;
  quota?: EvaluationQuota;
  onAttempt?: (attempt: NewAttemptInput, completed: number, total: number) => void | Promise<void>;
  signal?: AbortSignal;
};

export type StatusCounts = {
  passed: number;
  failed: number;
  errors: number;
  valid: number;
  total: number;
  passRate: number | null;
};

export type AttemptCostSummary = {
  tokensIn: number | null;
  tokensOut: number | null;
  tokensInPartial: boolean;
  tokensOutPartial: boolean;
  durationMs: number | null;
};

export type AttemptBackfillGroup<T extends EvalTestCase = EvalTestCase> = {
  neededRuns: number;
  testCases: T[];
};

type ExistingAttempt = Pick<NewAttemptInput, 'testCaseId' | 'runNumber'> &
  Partial<Pick<NewAttemptInput, 'status' | 'execModel' | 'judgeModel'>>;

export type AttemptBackfillPlan<
  T extends EvalTestCase = EvalTestCase,
  A extends ExistingAttempt = ExistingAttempt,
> = {
  groups: AttemptBackfillGroup<T>[];
  totalRuns: number;
  runNumberOffsets: Map<string, number>;
  reusable: A[];
  newCalls: { execution: number; judge: number };
};

export type CaseEvalSummary<T extends NewAttemptInput = NewAttemptInput> = {
  testCaseId: string;
  testCaseName: string;
  passed: number;
  failed: number;
  errors: number;
  total: number;
  passRate: number | null;
  attempts: T[];
};

export type EvaluationSummary<T extends NewAttemptInput = NewAttemptInput> = {
  versionId: string;
  runsPerCase: number;
  totalCases: number;
  totalAttempts: number;
  passedCount: number;
  failedCount: number;
  errorCount: number;
  passRate: number | null;
  errorRate: number;
  unreliable: boolean;
  totalTokensIn: number | null;
  totalTokensOut: number | null;
  tokensInPartial: boolean;
  tokensOutPartial: boolean;
  totalDurationMs: number | null;
  cases: CaseEvalSummary<T>[];
  attempts: T[];
};

/**
 * Sum numeric values while preserving `null` when every input is `null` or undefined.
 * Never fabricates `0` when providers omit usage or timing data (F6).
 */
export function sumNullable(values: ReadonlyArray<number | null | undefined>): number | null {
  let total = 0;
  let hasNumber = false;

  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value;
      hasNumber = true;
    }
  }

  return hasNumber ? total : null;
}

/**
 * Format token counts and duration for CLI/UI display, showing "unknown" for omitted values.
 */
export function formatCostDuration(stats: {
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  tokensInPartial?: boolean;
  tokensOutPartial?: boolean;
}): string {
  const { tokensIn, tokensOut, durationMs } = stats;
  const formatTokens = (value: number | null, partial?: boolean) =>
    value === null ? 'unknown' : String(value) + (partial ? ' (partial)' : '');

  const tokensPart =
    tokensIn === null && tokensOut === null
      ? 'tokens: unknown'
      : `tokens: ${formatTokens(tokensIn, stats.tokensInPartial)} in / ${formatTokens(tokensOut, stats.tokensOutPartial)} out`;

  const durationPart =
    durationMs === null
      ? 'duration: unknown'
      : durationMs >= 1000
        ? `duration: ${(durationMs / 1000).toFixed(2)}s`
        : `duration: ${durationMs}ms`;

  return `${tokensPart} · ${durationPart}`;
}

/**
 * Count pass, fail, and error attempts while computing non-error pass rate.
 */
export function summarizeStatusCounts(
  attempts: ReadonlyArray<Pick<NewAttemptInput, 'status'>>
): StatusCounts {
  let passed = 0;
  let failed = 0;
  let errors = 0;

  for (const attempt of attempts) {
    if (attempt.status === 'pass') passed += 1;
    else if (attempt.status === 'fail') failed += 1;
    else errors += 1;
  }

  const valid = passed + failed;
  return {
    passed,
    failed,
    errors,
    valid,
    total: attempts.length,
    passRate: valid > 0 ? passed / valid : null,
  };
}

/**
 * Aggregate execution + judge tokens and duration across attempts while preserving `null` when unknown.
 */
export function summarizeAttemptCosts(
  attempts: ReadonlyArray<
    Pick<
      NewAttemptInput,
      'execTokensIn' | 'judgeTokensIn' | 'execTokensOut' | 'judgeTokensOut' | 'execDurationMs' | 'judgeDurationMs'
    >
  >
): AttemptCostSummary {
  const calledJudge = attempts.filter((attempt) =>
    attempt.judgeDurationMs !== null || attempt.judgeTokensIn !== null || attempt.judgeTokensOut !== null
  );
  const inputUsage = [...attempts.map((a) => a.execTokensIn), ...calledJudge.map((a) => a.judgeTokensIn)];
  const outputUsage = [...attempts.map((a) => a.execTokensOut), ...calledJudge.map((a) => a.judgeTokensOut)];
  const tokensIn = sumNullable(inputUsage);
  const tokensOut = sumNullable(outputUsage);

  return {
    tokensIn,
    tokensOut,
    tokensInPartial: tokensIn !== null && inputUsage.includes(null),
    tokensOutPartial: tokensOut !== null && outputUsage.includes(null),
    durationMs: sumNullable(attempts.flatMap((a) => [a.execDurationMs, a.judgeDurationMs])),
  };
}

/**
 * Plan backfill/fresh runs for a split and compute per-case `runNumber` offsets
 * so appending attempts never collides with existing `runNumber` values.
 */
export function planAttemptBackfill<T extends EvalTestCase, A extends ExistingAttempt>(
  existingAttempts: ReadonlyArray<A>,
  splitCases: ReadonlyArray<T>,
  runsPerCase: number,
  fresh = false,
  models?: EvalModelConfig
): AttemptBackfillPlan<T, A> {
  const splitCaseIds = new Set(splitCases.map((tc) => tc.id));
  const successesByCase = new Map<string, A[]>();
  const runNumberOffsets = new Map<string, number>();
  const execModel = models && modelIdentity(models.exec);
  const judgeModel = models && modelIdentity(models.judge);

  for (const attempt of existingAttempts) {
    if (!splitCaseIds.has(attempt.testCaseId)) continue;
    const prevMax = runNumberOffsets.get(attempt.testCaseId) ?? 0;
    runNumberOffsets.set(attempt.testCaseId, Math.max(prevMax, attempt.runNumber));

    if (fresh || attempt.status === 'error') continue;
    if (models && (
      (attempt.status !== 'pass' && attempt.status !== 'fail') ||
      attempt.execModel !== execModel ||
      attempt.judgeModel !== judgeModel
    )) continue;

    const successes = successesByCase.get(attempt.testCaseId) ?? [];
    successes.push(attempt);
    successesByCase.set(attempt.testCaseId, successes);
  }

  const reusable: A[] = [];
  const byNeededRuns = new Map<number, T[]>();
  let totalRuns = 0;

  for (const testCase of splitCases) {
    const prior = successesByCase.get(testCase.id) ?? [];
    const selected = prior.sort((a, b) => b.runNumber - a.runNumber).slice(0, runsPerCase);
    reusable.push(...selected);
    const needed = runsPerCase - selected.length;
    if (needed <= 0) continue;

    totalRuns += needed;
    const group = byNeededRuns.get(needed) ?? [];
    group.push(testCase);
    byNeededRuns.set(needed, group);
  }

  const groups = Array.from(byNeededRuns.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([neededRuns, testCases]) => ({ neededRuns, testCases }));

  return {
    groups,
    totalRuns,
    runNumberOffsets,
    reusable,
    newCalls: { execution: totalRuns, judge: totalRuns },
  };
}

/** Run the same backfill policy with either storage adapter. */
export async function executeAttemptBackfill<A extends NewAttemptInput>(
  plan: AttemptBackfillPlan<EvalTestCase, A>,
  options: Omit<RunEvaluationOptions, 'testCases' | 'runsPerCase' | 'runNumberOffsets' | 'onAttempt'>,
  saveAttempt: (attempt: NewAttemptInput, completed: number) => Promise<A>
): Promise<{ attempts: A[]; remainingRuns: number; quotaError?: string }> {
  const quota = options.quota ?? {};
  const attempts = [...plan.reusable];
  let completed = 0;
  let successful = 0;

  for (const group of plan.groups) {
    if (quota.error) break;
    await runEvaluation({
      ...options,
      quota,
      testCases: group.testCases,
      runsPerCase: group.neededRuns,
      runNumberOffsets: plan.runNumberOffsets,
      onAttempt: async (attempt) => {
        if (attempt.status !== 'error') successful += 1;
        attempts.push(await saveAttempt(attempt, ++completed));
      },
    });
  }

  attempts.sort((a, b) => a.runNumber - b.runNumber);
  return { attempts, remainingRuns: plan.totalRuns - successful, quotaError: quota.error?.message };
}

/**
 * Summarize evaluation attempts per case and overall, excluding `error` attempts from pass rate
 * and flagging `unreliable` when `errorRate > 0.1` (F0, F1, F6).
 */
export function summarizeAttempts<T extends NewAttemptInput>(
  versionId: string,
  testCases: EvalTestCase[],
  attempts: T[],
  runsPerCase: number
): EvaluationSummary<T> {
  const attemptsByCase = new Map<string, T[]>();
  for (const attempt of attempts) {
    const existing = attemptsByCase.get(attempt.testCaseId);
    if (existing) {
      existing.push(attempt);
    } else {
      attemptsByCase.set(attempt.testCaseId, [attempt]);
    }
  }

  const cases: CaseEvalSummary<T>[] = testCases.map((tc) => {
    const caseAttempts = attemptsByCase.get(tc.id) ?? [];
    const counts = summarizeStatusCounts(caseAttempts);
    return {
      testCaseId: tc.id,
      testCaseName: tc.name,
      passed: counts.passed,
      failed: counts.failed,
      errors: counts.errors,
      total: counts.total,
      passRate: counts.passRate,
      attempts: caseAttempts,
    };
  });

  const overall = summarizeStatusCounts(attempts);
  const costs = summarizeAttemptCosts(attempts);
  const errorRate = overall.total > 0 ? overall.errors / overall.total : 0;

  return {
    versionId,
    runsPerCase,
    totalCases: testCases.length,
    totalAttempts: overall.total,
    passedCount: overall.passed,
    failedCount: overall.failed,
    errorCount: overall.errors,
    passRate: overall.passRate,
    errorRate,
    unreliable: errorRate > UNRELIABLE_ERROR_RATE_THRESHOLD,
    totalTokensIn: costs.tokensIn,
    totalTokensOut: costs.tokensOut,
    tokensInPartial: costs.tokensInPartial,
    tokensOutPartial: costs.tokensOutPartial,
    totalDurationMs: costs.durationMs,
    cases,
    attempts,
  };
}

function createAbortError(signal: AbortSignal): Error {
  if (signal.reason instanceof Error) {
    return signal.reason;
  }
  const err = new Error(typeof signal.reason === 'string' ? signal.reason : 'Evaluation aborted');
  err.name = 'AbortError';
  return err;
}

/**
 * Run every test case `runsPerCase` times (default 5) with bounded concurrency,
 * separate execution and judge providers, progress callbacks, and AbortSignal support.
 */
export async function runEvaluation(
  options: RunEvaluationOptions
): Promise<EvaluationSummary<NewAttemptInput>> {
  const {
    versionId,
    bundle,
    content,
    testCases,
    runsPerCase = DEFAULT_RUNS_PER_CASE,
    runNumberOffsets,
    concurrency = DEFAULT_MAX_CONCURRENT_TESTS,
    execProvider,
    judgeProvider = execProvider,
    models,
    quota = {},
    onAttempt,
    signal,
  } = options;

  if (!Number.isInteger(runsPerCase) || runsPerCase < 1) {
    throw new Error(`runsPerCase must be a positive integer, received ${runsPerCase}`);
  }

  if (signal?.aborted) {
    throw createAbortError(signal);
  }

  const tasks: Array<{ testCase: EvalTestCase; runNumber: number }> = [];
  for (const testCase of testCases) {
    const offset = runNumberOffsets?.get(testCase.id) ?? 0;
    for (let r = 1; r <= runsPerCase; r += 1) {
      tasks.push({ testCase, runNumber: offset + r });
    }
  }

  if (tasks.length === 0) {
    return summarizeAttempts(versionId, testCases, [], runsPerCase);
  }

  const total = tasks.length;
  const workerCount = Math.min(Math.max(1, Math.floor(concurrency)), total);
  const attempts: NewAttemptInput[] = new Array(total);
  let nextIndex = 0;
  let completed = 0;
  let storageFailed = false;

  async function executeTask(task: {
    testCase: EvalTestCase;
    runNumber: number;
  }): Promise<NewAttemptInput> {
    const { testCase, runNumber } = task;
    const rendered = renderPromptForCase({
      bundle,
      content,
      inputText: testCase.inputText,
    });

    const execStartedAt = Date.now();
    let execResponse: AIResponse;

    try {
      execResponse = await execProvider.generate(rendered, quota);
    } catch (err) {
      if (err instanceof ProviderDailyQuotaError) quota.error ??= err;
      return {
        versionId,
        testCaseId: testCase.id,
        runNumber,
        status: 'error',
        actualOutput: null,
        judgeReason: null,
        errorMessage: err instanceof Error ? err.message : String(err),
        execModel: models ? modelIdentity(models.exec) : null,
        judgeModel: models ? modelIdentity(models.judge) : null,
        execTokensIn: null,
        execTokensOut: null,
        judgeTokensIn: null,
        judgeTokensOut: null,
        execDurationMs: Math.max(0, Date.now() - execStartedAt),
        judgeDurationMs: null,
      };
    }

    if (signal?.aborted) {
      throw createAbortError(signal);
    }

    const execIdentity = models ? modelIdentity({ ...models.exec, model: execResponse.model }) : null;
    const wrongExec = models && execIdentity !== modelIdentity(models.exec);
    const judged = wrongExec ? null : await evaluateWithJudge({
      inputText: testCase.inputText,
      actualOutput: execResponse.text,
      expectedCriteria: testCase.expectedCriteria,
      judgeProvider,
      quota,
    });
    const judgeIdentity = models ? modelIdentity({ ...models.judge, model: judged?.judgeModel ?? models.judge.model }) : null;
    const wrongJudge = models && judgeIdentity !== modelIdentity(models.judge);
    const mismatch = wrongExec
      ? `Execution provider returned "${execResponse.model}" instead of "${models?.exec.model}".`
      : wrongJudge
        ? `Judge provider returned "${judged?.judgeModel}" instead of "${models?.judge.model}".`
        : null;

    return {
      versionId,
      testCaseId: testCase.id,
      runNumber,
      status: mismatch ? 'error' : judged?.status ?? 'error',
      actualOutput: execResponse.text,
      judgeReason: mismatch ? null : judged?.reason ?? null,
      errorMessage: mismatch ?? judged?.errorMessage ?? null,
      execModel: execIdentity?.slice(0, 255) ?? execResponse.model,
      judgeModel: judgeIdentity?.slice(0, 255) ?? judged?.judgeModel ?? null,
      execTokensIn: execResponse.tokensIn,
      execTokensOut: execResponse.tokensOut,
      judgeTokensIn: judged?.tokensIn ?? null,
      judgeTokensOut: judged?.tokensOut ?? null,
      execDurationMs: execResponse.durationMs,
      judgeDurationMs: judged?.durationMs ?? null,
    };
  }

  async function worker(): Promise<void> {
    while (true) {
      if (signal?.aborted) {
        throw createAbortError(signal);
      }

      const taskIndex = nextIndex;
      if (taskIndex >= total || quota.error || storageFailed) {
        return;
      }
      nextIndex += 1;

      const attempt = await executeTask(tasks[taskIndex]);
      attempts[taskIndex] = attempt;
      completed += 1;

      try {
        await onAttempt?.(attempt, completed, total);
      } catch (error) {
        storageFailed = true;
        throw error;
      }
    }
  }

  const workers = await Promise.allSettled(Array.from({ length: workerCount }, () => worker()));
  const failure = workers.find((worker) => worker.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;

  return summarizeAttempts(versionId, testCases, attempts.filter(Boolean), runsPerCase);
}
