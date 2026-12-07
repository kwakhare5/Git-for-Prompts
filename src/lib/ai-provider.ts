import { z } from 'zod';
import {
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GROQ_EVALUATION_MODEL,
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  GROQ_URL,
  OPENROUTER_FALLBACK_EVALUATION_MODELS,
  OPENROUTER_FALLBACK_EXECUTION_MODELS,
  OPENROUTER_URL,
  type AIExecuteParams,
  type AIProvider,
  type AIResponse,
} from '@gfp/core';

export type SupportedProvider = 'groq' | 'openrouter' | 'ollama';
export type ProviderRole = 'execution' | 'evaluation';

export interface ProviderEndpointConfig {
  provider: SupportedProvider;
  model: string;
}

export interface EvalProviderConfig {
  exec: ProviderEndpointConfig;
  judge: ProviderEndpointConfig;
}

export interface ProviderOverrides {
  execProvider?: SupportedProvider;
  execModel?: string;
  judgeProvider?: SupportedProvider;
  judgeModel?: string;
}

export const supportedProviderSchema = z.enum(['groq', 'openrouter', 'ollama']);

export const providerOverrideSchema = z.object({
  execProvider: supportedProviderSchema.optional(),
  execModel: z.string().trim().min(1).max(255).optional(),
  judgeProvider: supportedProviderSchema.optional(),
  judgeModel: z.string().trim().min(1).max(255).optional(),
});

const DEFAULT_OLLAMA_BASE_URL = 'http://localhost:11434';
const DEFAULT_OLLAMA_MODEL = 'llama3.2';

function parseProviderEnv(raw: string | undefined): SupportedProvider | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  const parsed = supportedProviderSchema.safeParse(normalized);
  if (!parsed.success) {
    throw new Error(
      `Unsupported AI provider "${raw}". Expected one of: groq, openrouter, ollama.`
    );
  }
  return parsed.data;
}

function getDefaultModel(provider: SupportedProvider, role: ProviderRole): string {
  switch (provider) {
    case 'groq':
      return role === 'execution'
        ? DEFAULT_GROQ_EXECUTION_MODEL
        : DEFAULT_GROQ_EVALUATION_MODEL;
    case 'openrouter':
      return role === 'execution'
        ? DEFAULT_OPENROUTER_EXECUTION_MODEL
        : DEFAULT_OPENROUTER_EVALUATION_MODEL;
    case 'ollama':
      return process.env.OLLAMA_MODEL?.trim() || DEFAULT_OLLAMA_MODEL;
  }
}

/**
 * Resolve execution and judge (evaluation) provider/model configuration from
 * environment variables and optional per-request overrides.
 *
 * Defaults the judge to the execution provider/model ONLY when no separate
 * evaluation provider or evaluation model is configured.
 */
export function resolveEvalProviderConfig(
  overrides?: ProviderOverrides
): EvalProviderConfig {
  const envExecProvider = parseProviderEnv(process.env.EXECUTION_PROVIDER);
  const envExecModel = process.env.EXECUTION_MODEL?.trim() || undefined;
  const envJudgeProvider = parseProviderEnv(process.env.EVALUATION_PROVIDER);
  const envJudgeModel = process.env.EVALUATION_MODEL?.trim() || undefined;

  const execProvider: SupportedProvider =
    overrides?.execProvider ?? envExecProvider ?? 'groq';
  const execModel =
    overrides?.execModel?.trim() ||
    envExecModel ||
    getDefaultModel(execProvider, 'execution');

  const hasExplicitJudgeProvider = Boolean(overrides?.judgeProvider || envJudgeProvider);
  const hasExplicitJudgeModel = Boolean(overrides?.judgeModel?.trim() || envJudgeModel);

  let judgeProvider: SupportedProvider;
  let judgeModel: string;

  if (!hasExplicitJudgeProvider && !hasExplicitJudgeModel) {
    judgeProvider = execProvider;
    judgeModel = execModel;
  } else {
    judgeProvider = overrides?.judgeProvider ?? envJudgeProvider ?? execProvider;
    judgeModel =
      overrides?.judgeModel?.trim() ||
      envJudgeModel ||
      getDefaultModel(judgeProvider, 'evaluation');
  }

  return {
    exec: { provider: execProvider, model: execModel },
    judge: { provider: judgeProvider, model: judgeModel },
  };
}

function parseFallbackEnv(envValue: string | undefined): string[] {
  if (!envValue) return [];
  return envValue
    .split(',')
    .map((m) => m.trim())
    .filter((m) => m.length > 0);
}

function getOpenRouterCandidateModels(
  primaryModel: string,
  role: ProviderRole,
  explicitFallbacks?: string[]
): string[] {
  const envFallbacks =
    role === 'execution'
      ? parseFallbackEnv(process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS)
      : parseFallbackEnv(process.env.OPENROUTER_FALLBACK_EVALUATION_MODELS);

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

function resolveOllamaChatCompletionsUrl(): string {
  const raw = (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const base = raw.replace(/\/v1$/i, '');
  return `${base}/v1/chat/completions`;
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

export interface CreateAIProviderOptions {
  provider: SupportedProvider;
  model: string;
  role?: ProviderRole;
  timeoutMs?: number;
  fallbackModels?: string[];
}

/**
 * Create an `@gfp/core` `AIProvider` backed by `fetch` for Groq, OpenRouter, or Ollama.
 */
export function createAIProvider(options: CreateAIProviderOptions): AIProvider {
  const {
    provider,
    model,
    role = 'execution',
    timeoutMs = DEFAULT_AI_TIMEOUT_MS,
    fallbackModels,
  } = options;

  return {
    async generate(params: AIExecuteParams): Promise<AIResponse> {
      let url: string;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (provider === 'groq') {
        const apiKey = process.env.GROQ_API_KEY?.trim();
        if (!apiKey) {
          throw new Error('GROQ_API_KEY is not configured');
        }
        url = GROQ_URL;
        headers.Authorization = `Bearer ${apiKey}`;
      } else if (provider === 'openrouter') {
        const apiKey = process.env.OPENROUTER_API_KEY?.trim();
        if (!apiKey) {
          throw new Error('OPENROUTER_API_KEY is not configured');
        }
        url = OPENROUTER_URL;
        headers.Authorization = `Bearer ${apiKey}`;
        headers['HTTP-Referer'] = 'https://gitforprompts.vercel.app';
        headers['X-Title'] = 'Git for Prompts';
      } else {
        url = resolveOllamaChatCompletionsUrl();
      }

      const candidateModels =
        provider === 'openrouter'
          ? getOpenRouterCandidateModels(model, role, fallbackModels)
          : [model];

      let lastError: Error | null = null;

      for (let i = 0; i < candidateModels.length; i += 1) {
        const candidateModel = candidateModels[i];
        const hasNextCandidate = i < candidateModels.length - 1;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const startedAt = Date.now();

        try {
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(buildRequestBody(candidateModel, params)),
            signal: controller.signal,
          });

          if (!response.ok) {
            const detail = await readErrorDetails(response);
            const retryableOpenRouterStatus =
              provider === 'openrouter' &&
              (response.status === 429 || response.status >= 500);

            lastError = new Error(
              `${provider} request failed (${response.status}) for model "${candidateModel}": ${detail}`
            );

            if (retryableOpenRouterStatus && hasNextCandidate) {
              continue;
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
              `${provider} returned an invalid response without message content for model "${candidateModel}".`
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
          if (err instanceof Error && err.name === 'AbortError') {
            throw new Error(
              `${provider} request timed out after ${timeoutMs}ms for model "${candidateModel}".`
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

      throw lastError ?? new Error(`${provider} request failed with no candidate models.`);
    },
  };
}

/**
 * Create separate execution and evaluation (judge) providers from env + optional overrides.
 */
export function createEvalProviders(overrides?: ProviderOverrides): {
  execProvider: AIProvider;
  judgeProvider: AIProvider;
  config: EvalProviderConfig;
} {
  const config = resolveEvalProviderConfig(overrides);
  const execProvider = createAIProvider({
    provider: config.exec.provider,
    model: config.exec.model,
    role: 'execution',
  });
  const judgeProvider = createAIProvider({
    provider: config.judge.provider,
    model: config.judge.model,
    role: 'evaluation',
  });

  return { execProvider, judgeProvider, config };
}
