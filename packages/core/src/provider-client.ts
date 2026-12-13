/**
 * Shared OpenAI-compatible HTTP chat-completions provider client for @gfp/core.
 *
 * Zero external HTTP/SDK dependencies. Used by both the Next.js Web backend
 * and the CLI runner so request shaping, OpenRouter fallback chains, tool-call
 * output handling, usage extraction, and timeouts stay identical.
 */

import {
  DEFAULT_AI_TIMEOUT_MS,
  OPENROUTER_FALLBACK_EVALUATION_MODELS,
  OPENROUTER_FALLBACK_EXECUTION_MODELS,
} from './ai-config.js';
import type { AIExecuteParams, AIProvider, AIResponse } from './eval.js';

export class ProviderDailyQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderDailyQuotaError';
  }
}

/** Shared by all execution and judge calls in one command/request. */
export type EvaluationQuota = { error?: ProviderDailyQuotaError };

function isDailyQuotaError(status: number, detail: string): boolean {
  return status === 429 &&
    /\b(?:tokens?|requests?) per day\b|\b(?:TPD|RPD)\b|per[- ]day|daily (?:quota|limit)/i.test(detail);
}

export type OpenAICompatibleRole = 'execution' | 'evaluation';

export interface OpenAICompatibleProviderOptions {
  providerName: string;
  endpoint: string;
  model: string;
  apiKey?: string;
  requiresApiKey?: boolean;
  missingApiKeyMessage?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  fallbackModels?: string[];
  retryOn429And5xx?: boolean;
  max429Retries?: number;
  maxRetryDelayMs?: number;
  onBeforeRequest?: () => void;
  /** Prepare a request and optionally check it again immediately before dispatch. */
  beforeFetch?: () => Promise<(() => void) | void>;
  signal?: AbortSignal;
}

interface ChatCompletionPayload {
  model?: unknown;
  choices?: Array<{
    message?: {
      content?: unknown;
      tool_calls?: unknown;
    };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
  } | null;
  error?: {
    message?: unknown;
  };
}

function toFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parseModelFallbackList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m.length > 0);
}

/**
 * Deduplicate and order primary + fallback OpenRouter models.
 */
export function getOpenRouterCandidateModels(
  primaryModel: string,
  role: OpenAICompatibleRole,
  explicitFallbacks?: string[],
  envFallbackRaw?: string
): string[] {
  const envFallbacks = parseModelFallbackList(envFallbackRaw);
  const defaultFallbacks =
    role === 'execution'
      ? OPENROUTER_FALLBACK_EXECUTION_MODELS
      : OPENROUTER_FALLBACK_EVALUATION_MODELS;

  const fallbacks =
    explicitFallbacks ?? (envFallbacks.length > 0 ? envFallbacks : defaultFallbacks);

  const seen = new Set<string>([primaryModel]);
  const candidates = [primaryModel];
  for (const model of fallbacks) {
    if (!seen.has(model)) {
      seen.add(model);
      candidates.push(model);
    }
  }
  return candidates;
}

function buildRequestBody(model: string, params: AIExecuteParams): Record<string, unknown> {
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemPrompt && params.systemPrompt.length > 0) {
    messages.push({ role: 'system', content: params.systemPrompt });
  }
  messages.push({ role: 'user', content: params.userPrompt });

  const body: Record<string, unknown> = {
    model,
    messages,
  };

  if (typeof params.temperature === 'number') {
    body.temperature = params.temperature;
  }
  if (typeof params.maxTokens === 'number') {
    body.max_tokens = params.maxTokens;
  }
  if (typeof params.topP === 'number') {
    body.top_p = params.topP;
  }
  if (params.responseFormat) {
    if (params.responseFormat.type === 'json_object') {
      body.response_format = { type: 'json_object' };
    } else if (params.responseFormat.type === 'json_schema') {
      body.response_format = params.responseFormat.schema
        ? { type: 'json_schema', json_schema: params.responseFormat.schema }
        : { type: 'json_object' };
    } else {
      body.response_format = { type: 'text' };
    }
  }
  if (params.tools && params.tools.length > 0) {
    body.tools = params.tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    }));
  }

  return body;
}

async function readErrorDetails(response: Response): Promise<string> {
  try {
    const raw = await response.text();
    if (!raw) return response.statusText || `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(raw) as ChatCompletionPayload;
      if (typeof parsed.error?.message === 'string' && parsed.error.message.length > 0) {
        return parsed.error.message;
      }
    } catch {
      // Non-JSON error body
    }
    return raw.slice(0, 300);
  } catch {
    return response.statusText || `HTTP ${response.status}`;
  }
}

function parseRetryAfterMs(response: Response, detail: string, maxDelayMs: number): number {
  const header = response.headers.get('retry-after');
  if (header) {
    const seconds = Number(header.trim());
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(maxDelayMs, Math.ceil(seconds * 1000) + 250);
    }
  }
  const match = detail.match(/try again in\s+(\d+(?:\.\d+)?)s/i);
  if (match) {
    const seconds = Number(match[1]);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(maxDelayMs, Math.ceil(seconds * 1000) + 250);
    }
  }
  return Math.min(maxDelayMs, 5_000);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

/**
 * Create a fetch-backed `AIProvider` for any OpenAI-compatible chat completions API.
 */
export function createOpenAICompatibleProvider(
  options: OpenAICompatibleProviderOptions
): AIProvider {
  const {
    providerName,
    endpoint,
    model,
    apiKey,
    requiresApiKey = false,
    missingApiKeyMessage,
    headers: extraHeaders,
    timeoutMs = DEFAULT_AI_TIMEOUT_MS,
    fallbackModels,
    retryOn429And5xx = false,
    max429Retries = 0,
    maxRetryDelayMs = 30_000,
    onBeforeRequest,
    beforeFetch,
    signal,
  } = options;

  return {
    async generate(params: AIExecuteParams, quota?: EvaluationQuota): Promise<AIResponse> {
      onBeforeRequest?.();

      const trimmedKey = apiKey?.trim();
      if (requiresApiKey && !trimmedKey) {
        throw new Error(missingApiKeyMessage ?? `${providerName} API key is not configured`);
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...extraHeaders,
      };
      if (trimmedKey) {
        headers.Authorization = `Bearer ${trimmedKey}`;
      }

      const candidateModels =
        fallbackModels && fallbackModels.length > 0
          ? Array.from(new Set([model, ...fallbackModels]))
          : [model];

      let lastError: Error | null = null;

      for (let i = 0; i < candidateModels.length; i += 1) {
        const candidateModel = candidateModels[i];
        const hasNextCandidate = i < candidateModels.length - 1;
        let rateLimitAttempt = 0;

        while (true) {
          if (quota?.error) throw quota.error;
          signal?.throwIfAborted();
          const checkDispatch = beforeFetch ? await beforeFetch() : undefined;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          const startedAt = Date.now();

          try {
            const request = {
              method: 'POST',
              headers,
              body: JSON.stringify(buildRequestBody(candidateModel, params)),
              signal: signal ? AbortSignal.any([signal, controller.signal]) : controller.signal,
            };
            signal?.throwIfAborted();
            checkDispatch?.();
            const response = await fetch(endpoint, request);

            if (!response.ok) {
              const detail = await readErrorDetails(response);

              if (isDailyQuotaError(response.status, detail)) {
                const error = new ProviderDailyQuotaError(
                  `${providerName} daily quota exhausted for model "${candidateModel}": ${detail}`
                );
                if (quota) quota.error ??= error;
                throw error;
              }

              if (response.status === 429 && rateLimitAttempt < max429Retries) {
                rateLimitAttempt += 1;
                const delayMs = parseRetryAfterMs(response, detail, maxRetryDelayMs);
                clearTimeout(timer);
                await sleep(delayMs, signal);
                continue;
              }

              const retryable =
                retryOn429And5xx && (response.status === 429 || response.status >= 500);

              lastError = new Error(
                `${providerName} request failed (${response.status}) for model "${candidateModel}": ${detail}`
              );

              if (retryable && hasNextCandidate) {
                break;
              }
              throw lastError;
            }

            const payload = (await response.json()) as ChatCompletionPayload;
            const durationMs = Math.max(0, Date.now() - startedAt);
            const message = payload.choices?.[0]?.message;

            let text: string;
            if (typeof message?.content === 'string') {
              text = message.content;
            } else if (message?.tool_calls !== undefined && message.tool_calls !== null) {
              text = JSON.stringify(message.tool_calls);
            } else {
              throw new Error(
                `${providerName} returned an invalid response without message content for model "${candidateModel}".`
              );
            }

            const resolvedModel =
              typeof payload.model === 'string' && payload.model.trim().length > 0
                ? payload.model
                : candidateModel;

            return {
              text,
              model: resolvedModel,
              tokensIn: toFiniteNumberOrNull(payload.usage?.prompt_tokens),
              tokensOut: toFiniteNumberOrNull(payload.usage?.completion_tokens),
              durationMs,
            };
          } catch (err) {
            signal?.throwIfAborted();
            if (err instanceof Error && err.name === 'AbortError') {
              throw new Error(
                `${providerName} request timed out after ${timeoutMs}ms for model "${candidateModel}".`
              );
            }
            if (err instanceof Error) {
              throw err;
            }
            throw new Error(String(err));
          } finally {
            clearTimeout(timer);
          }
        }
      }

      throw lastError ?? new Error(`${providerName} request failed with no candidate models.`);
    },
  };
}
