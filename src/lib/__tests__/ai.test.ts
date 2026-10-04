import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import {
  GROQ_URL,
  OPENROUTER_URL,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_GROQ_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  OPENROUTER_FALLBACK_EXECUTION_MODELS,
  OPENROUTER_FALLBACK_EVALUATION_MODELS,
} from '@gfp/core';
import { extractJson, runSingleTestCase } from '../ai';

// The exact model chains `src/lib/ai.ts` builds from @gfp/core defaults
// (test env leaves GROQ_/OPENROUTER_*_MODEL unset).
const EXECUTION_CHAIN = [
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  ...OPENROUTER_FALLBACK_EXECUTION_MODELS.filter((m) => m !== DEFAULT_OPENROUTER_EXECUTION_MODEL),
];
const EVALUATION_CHAIN = [
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  ...OPENROUTER_FALLBACK_EVALUATION_MODELS.filter((m) => m !== DEFAULT_OPENROUTER_EVALUATION_MODEL),
];

// ─── Original suite — must still pass unmodified ──────────────────────────
describe('extractJson (existing coverage)', () => {
  it('parses a bare JSON object', () => {
    const input = '{"passed": true, "reason": "criteria met"}';
    expect(extractJson(input)).toEqual({ passed: true, reason: 'criteria met' });
  });

  it('extracts JSON from markdown code block wrapping', () => {
    const input = 'Sure! ```json\n{"passed": true, "reason": "ok"}\n```';
    expect(extractJson(input)).toEqual({ passed: true, reason: 'ok' });
  });

  it('extracts JSON from explanatory prose prefix', () => {
    const input = 'Here is my evaluation: {"passed": false, "reason": "missing refund mention"}';
    expect(extractJson(input)).toEqual({ passed: false, reason: 'missing refund mention' });
  });

  it('handles nested JSON correctly (uses last closing brace)', () => {
    const input = '{"passed": true, "meta": {"score": 9}, "reason": "good"}';
    const result = extractJson(input) as { passed: boolean; meta: { score: number }; reason: string };
    expect(result.passed).toBe(true);
    expect(result.meta.score).toBe(9);
    expect(result.reason).toBe('good');
  });

  it('throws SyntaxError when no JSON object is present', () => {
    expect(() => extractJson('No JSON here at all')).toThrow(SyntaxError);
    expect(() => extractJson('')).toThrow(SyntaxError);
    expect(() => extractJson('passed: true')).toThrow(SyntaxError);
  });

  it('throws SyntaxError on malformed JSON', () => {
    expect(() => extractJson('{passed: true}')).toThrow();
  });
});

// ─── New adversarial cases the OLD indexOf/lastIndexOf implementation
// silently mangled or corrupted. Each of these reproduces a realistic LLM
// response shape and pins the FIXED behavior.
describe('extractJson (adversarial cases exposing the old bug)', () => {
  it('ignores a brace that appears in trailing prose after the JSON', () => {
    // OLD BEHAVIOR: lastIndexOf('}') finds the '}' in "(see docs {here})",
    // producing "...criteria\"} extra text (see docs {here" -> JSON.parse throws,
    // and evaluateOutput silently degrades to a false negative on a passing test.
    const input = '{"passed": true, "reason": "met criteria"} (see docs {here})';
    expect(extractJson(input)).toEqual({ passed: true, reason: 'met criteria' });
  });

  it('ignores a curly-brace emoticon after the JSON', () => {
    const input = '{"passed": true, "reason": "all good"} :}';
    expect(extractJson(input)).toEqual({ passed: true, reason: 'all good' });
  });

  it('is not confused by a brace character inside a string value', () => {
    const input = '{"passed": false, "reason": "output used a { placeholder } instead of real data"}';
    const result = extractJson(input) as { passed: boolean; reason: string };
    expect(result.passed).toBe(false);
    expect(result.reason).toBe('output used a { placeholder } instead of real data');
  });

  it('is not confused by an escaped quote adjacent to a brace inside a string', () => {
    const input = String.raw`{"passed": true, "reason": "the output said \"done}\" verbatim"}`;
    const result = extractJson(input) as { passed: boolean; reason: string };
    expect(result.passed).toBe(true);
    expect(result.reason).toBe('the output said "done}" verbatim');
  });

  it('takes the first complete object when two JSON objects appear in one reply', () => {
    // OLD BEHAVIOR: lastIndexOf('}') would span across both objects, merging
    // them into one invalid slice and throwing.
    const input = '{"passed": true, "reason": "first"} then here is another one {"passed": false, "reason": "second"}';
    expect(extractJson(input)).toEqual({ passed: true, reason: 'first' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Provider failure paths. Only the network boundary (global fetch) is mocked —
// real env handling, fallback loops, timeout mapping, and evaluator parsing in
// src/lib/ai.ts run unmodified.
// ─────────────────────────────────────────────────────────────────────────────

type AiCall = {
  url: string;
  model: string;
  jsonMode: boolean;
  signal: AbortSignal;
};

function providerSuccess(content: string): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function providerError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubProviderFetch(respond: (call: AiCall) => Response | Promise<Response>) {
  const calls: AiCall[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      response_format?: { type?: string };
    };
    const signal = init?.signal ?? null;
    if (!signal) throw new Error('AI request was sent without an AbortSignal');
    const call: AiCall = {
      url,
      model: body.model,
      jsonMode: body.response_format?.type === 'json_object',
      signal,
    };
    calls.push(call);
    return respond(call);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

const ENV_KEYS = ['GROQ_API_KEY', 'OPENROUTER_API_KEY'] as const;
const savedEnv = new Map<string, string | undefined>();

const testCase = { inputText: 'hi', expectedCriteria: 'greets the user' };

function mockTestCaseEnv() {
  process.env.GROQ_API_KEY = 'test-groq-key';
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
}

describe('runSingleTestCase — provider failure paths', () => {
  beforeAll(() => {
    for (const key of ENV_KEYS) savedEnv.set(key, process.env[key]);
  });

  afterAll(() => {
    for (const key of ENV_KEYS) {
      const value = savedEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  beforeEach(() => {
    // ai.ts reads provider keys on every call; start each test from "unset".
    for (const key of ENV_KEYS) delete process.env[key];
    // Fallback logging is expected; keep test output clean but still assertable.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('falls back from a failing Groq to OpenRouter for both execution and evaluation', async () => {
    mockTestCaseEnv();
    const { calls, fetchMock } = stubProviderFetch((call) => {
      if (call.url === GROQ_URL) return providerError(500, 'groq is overloaded');
      if (call.jsonMode) return providerSuccess('{"passed": true, "reason": "Output greets the user"}');
      return providerSuccess('Hello! How can I help?');
    });

    const result = await runSingleTestCase('You are a greeter', testCase);

    expect(result).toEqual({
      passed: true,
      actualOutput: 'Hello! How can I help?',
      reason: 'Output greets the user',
    });
    // Exact order: Groq(exec) -> OpenRouter(exec) -> Groq(eval) -> OpenRouter(eval)
    expect(calls.map((c) => c.url)).toEqual([GROQ_URL, OPENROUTER_URL, GROQ_URL, OPENROUTER_URL]);
    expect(calls.map((c) => c.model)).toEqual([
      DEFAULT_GROQ_EXECUTION_MODEL,
      EXECUTION_CHAIN[0],
      DEFAULT_GROQ_EVALUATION_MODEL,
      EVALUATION_CHAIN[0],
    ]);
    expect(calls.map((c) => c.jsonMode)).toEqual([false, false, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(vi.mocked(console.warn)).toHaveBeenCalledTimes(2);
    expect(String(vi.mocked(console.warn).mock.calls[0]?.[0])).toContain('Groq failed');
  });

  it('propagates the last non-2xx provider error after exhausting the exact execution fallback order', async () => {
    mockTestCaseEnv();
    const { calls } = stubProviderFetch((call) => {
      if (call.url === GROQ_URL) return providerError(503, 'groq unavailable');
      return providerError(500, `upstream failure for ${call.model}`);
    });

    await expect(runSingleTestCase('You are a greeter', testCase)).rejects.toThrow(
      `upstream failure for ${EXECUTION_CHAIN[EXECUTION_CHAIN.length - 1]}`
    );

    expect(calls.map((c) => c.url)).toEqual([
      GROQ_URL,
      ...EXECUTION_CHAIN.map(() => OPENROUTER_URL),
    ]);
    expect(calls.slice(1).map((c) => c.model)).toEqual(EXECUTION_CHAIN);
  });

  it('propagates the last evaluator error when the evaluation fallback chain is exhausted', async () => {
    // Execution succeeds, evaluation fails on every model: the real error must
    // surface (runSingleTestCase must not fabricate a `passed: false` result).
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch((call) => {
      if (!call.jsonMode) return providerSuccess('some output');
      return providerError(500, `evaluator down on ${call.model}`);
    });

    await expect(runSingleTestCase('You are a greeter', testCase)).rejects.toThrow(
      `evaluator down on ${EVALUATION_CHAIN[EVALUATION_CHAIN.length - 1]}`
    );

    expect(calls.map((c) => c.model)).toEqual([EXECUTION_CHAIN[0], ...EVALUATION_CHAIN]);
  });

  it('short-circuits an insufficient-credit 429 as a quota error without trying fallback models', async () => {
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch(() => providerError(429, 'Insufficient credits remaining on this key'));

    await expect(runSingleTestCase('You are a greeter', testCase)).rejects.toThrow(
      'OpenRouter API quota or balance exhausted. Please verify your OpenRouter credits.'
    );

    // Exactly one attempt: the loop must stop before any fallback model.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.model).toBe(EXECUTION_CHAIN[0]);
    // The quota throw happens before the per-model failure warning.
    expect(vi.mocked(console.warn)).not.toHaveBeenCalled();
  });

  it('short-circuits a 402 payment error as a quota error', async () => {
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch(() => providerError(402, '402 Payment Required: add credits'));

    await expect(runSingleTestCase('You are a greeter', testCase)).rejects.toThrow(
      'OpenRouter API quota or balance exhausted. Please verify your OpenRouter credits.'
    );

    expect(calls).toHaveLength(1);
  });

  it('does not short-circuit a plain 429 rate-limit error (documented real behavior)', async () => {
    // ai.ts decides quota exhaustion from the error MESSAGE text ('credit',
    // 'quota', 'balance', '402'), not the status code. A 429 with no such text
    // must fall through to the next model.
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch((call) => {
      if (call.jsonMode) return providerSuccess('{"passed": true, "reason": "meets criteria"}');
      if (call.model === EXECUTION_CHAIN[0]) return providerError(429, 'Rate limit exceeded, retry later');
      return providerSuccess('fallback model output');
    });

    const result = await runSingleTestCase('You are a greeter', testCase);

    expect(result.passed).toBe(true);
    expect(result.actualOutput).toBe('fallback model output');
    expect(calls.map((c) => c.model)).toEqual([
      EXECUTION_CHAIN[0],
      EXECUTION_CHAIN[1],
      EVALUATION_CHAIN[0],
    ]);
  });

  it('times out each model via the abort signal and reports the timeout error', async () => {
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch(
      (call) =>
        new Promise<Response>((_resolve, reject) => {
          const abortError = new Error('The operation was aborted.');
          abortError.name = 'AbortError';
          call.signal.addEventListener('abort', () => reject(abortError));
        })
    );

    vi.useFakeTimers();
    const pending = runSingleTestCase('You are a greeter', testCase);
    const rejection = expect(pending).rejects.toThrow(
      `AI request timed out after ${DEFAULT_AI_TIMEOUT_MS}ms`
    );

    // Timeouts are not quota errors, so every execution fallback model gets its
    // own 30s window before the last timeout error propagates.
    for (let i = 0; i < EXECUTION_CHAIN.length; i++) {
      await vi.advanceTimersByTimeAsync(DEFAULT_AI_TIMEOUT_MS + 1);
    }
    await rejection;

    expect(calls.map((c) => c.model)).toEqual(EXECUTION_CHAIN);
    expect(calls.every((c) => c.signal.aborted)).toBe(true);
  });

  it('fails with a clear error and never calls fetch when no API keys are configured', async () => {
    const { fetchMock } = stubProviderFetch(() => providerSuccess('should never be called'));

    await expect(runSingleTestCase('You are a greeter', testCase)).rejects.toThrow(
      'No AI provider API keys configured (GROQ_API_KEY or OPENROUTER_API_KEY)'
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    { label: 'plain prose instead of JSON', reply: 'I am not sure whether it passes, sorry!' },
    { label: 'truncated JSON', reply: '{"passed": true, "reason": "truncated' },
  ])('degrades to passed:false when the evaluator returns $label', async ({ reply }) => {
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    stubProviderFetch((call) =>
      call.jsonMode ? providerSuccess(reply) : providerSuccess('Paris is the capital of France.')
    );

    const result = await runSingleTestCase('You are a greeter', testCase);

    expect(result).toEqual({
      passed: false,
      actualOutput: 'Paris is the capital of France.',
      reason: 'Evaluator returned an invalid response format',
    });
  });

  it.each([
    { label: 'a non-boolean passed field', reply: '{"passed": "true", "reason": "looks fine"}' },
    { label: 'a missing passed field', reply: '{"verdict": true, "reason": "looks fine"}' },
    { label: 'a non-string reason field', reply: '{"passed": true, "reason": 42}' },
  ])('degrades to passed:false when the evaluator payload has $label', async ({ reply }) => {
    // A JSON object that parses but does not match the strict schema must fail
    // closed — never be cast through and reported as a genuine pass.
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch((call) =>
      call.jsonMode ? providerSuccess(reply) : providerSuccess('Paris is the capital of France.')
    );

    const result = await runSingleTestCase('You are a greeter', testCase);

    expect(result).toEqual({
      passed: false,
      actualOutput: 'Paris is the capital of France.',
      reason: 'Evaluator returned an invalid response format',
    });
    // The second call is the evaluator (JSON mode); it parsed, but the shape
    // was rejected by the strict schema.
    expect(calls).toHaveLength(2);
    expect(calls[1]?.jsonMode).toBe(true);
  });

  it('recovers after a non-2xx with a non-JSON error body and normalizes it to the status code', async () => {
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    const { calls } = stubProviderFetch((call) => {
      if (call.jsonMode) return providerSuccess('{"passed": true, "reason": "meets criteria"}');
      if (call.model === EXECUTION_CHAIN[0]) return new Response('Service Unavailable', { status: 503 });
      return providerSuccess('recovered output');
    });

    const result = await runSingleTestCase('You are a greeter', testCase);

    expect(result).toEqual({
      passed: true,
      actualOutput: 'recovered output',
      reason: 'meets criteria',
    });
    expect(calls.map((c) => c.model)).toEqual([
      EXECUTION_CHAIN[0],
      EXECUTION_CHAIN[1],
      EVALUATION_CHAIN[0],
    ]);
    // response.json() failed on the plain-text body, so the thrown message is
    // the normalized `API error: <status>`.
    expect(String(vi.mocked(console.warn).mock.calls[0]?.[1])).toBe('API error: 503');
  });
});
