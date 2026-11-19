import { z } from 'zod';
import {
  createOpenAICompatibleProvider,
  DEFAULT_AI_TIMEOUT_MS,
  getOpenRouterCandidateModels,
  GROQ_URL,
  OPENROUTER_URL,
  resolveEvalModels,
  SUPPORTED_PROVIDERS,
  type EvalModelConfig,
  type ModelEndpoint,
  type PromptBundle,
  type SupportedProvider,
  type AIProvider,
} from '@gfp/core';

export type { SupportedProvider };
export type ProviderRole = 'execution' | 'evaluation';

export type ProviderEndpointConfig = ModelEndpoint;
export type EvalProviderConfig = EvalModelConfig;

export interface ProviderOverrides {
  execProvider?: SupportedProvider;
  execModel?: string;
  judgeProvider?: SupportedProvider;
  judgeModel?: string;
}

export const supportedProviderSchema = z.enum(SUPPORTED_PROVIDERS);

export const providerOverrideSchema = z.object({
  execProvider: supportedProviderSchema.optional(),
  execModel: z.string().trim().min(1).max(255).optional(),
  judgeProvider: supportedProviderSchema.optional(),
  judgeModel: z.string().trim().min(1).max(255).optional(),
});

const DEFAULT_OLLAMA_BASE_URL = 'http://localhost:11434';
export function resolveEvalProviderConfig(
  overrides?: ProviderOverrides,
  bundle?: PromptBundle | null
): EvalProviderConfig {
  return resolveEvalModels({
    exec: { provider: overrides?.execProvider, model: overrides?.execModel },
    judge: { provider: overrides?.judgeProvider, model: overrides?.judgeModel },
    saved: bundle?.modelConfig,
    env: process.env,
  });
}

export function assertEvalCredentials(
  config: EvalProviderConfig,
  roles: readonly (keyof EvalProviderConfig)[] = ['exec', 'judge']
): void {
  for (const role of roles) {
    const { provider } = config[role];
    if (provider === 'groq' && !process.env.GROQ_API_KEY?.trim()) {
      throw new Error('GROQ_API_KEY is not configured');
    }
    if (provider === 'openrouter' && !process.env.OPENROUTER_API_KEY?.trim()) {
      throw new Error('OPENROUTER_API_KEY is not configured');
    }
  }
}

function resolveOllamaChatCompletionsUrl(): string {
  const raw = (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL).replace(
    /\/+$/,
    ''
  );
  const base = raw.replace(/\/v1$/i, '');
  return `${base}/v1/chat/completions`;
}

export interface CreateAIProviderOptions {
  provider: SupportedProvider;
  model: string;
  role?: ProviderRole;
  timeoutMs?: number;
  fallbackModels?: string[];
  pinned?: boolean;
  beforeFetch?: () => Promise<(() => void) | void>;
  signal?: AbortSignal;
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
    pinned = false,
    beforeFetch,
    signal,
  } = options;

  if (provider === 'groq') {
    return createOpenAICompatibleProvider({
      providerName: 'groq',
      endpoint: GROQ_URL,
      model,
      apiKey: process.env.GROQ_API_KEY,
      requiresApiKey: true,
      missingApiKeyMessage: 'GROQ_API_KEY is not configured',
      timeoutMs,
      max429Retries: pinned ? 3 : 0,
      beforeFetch,
      signal,
    });
  }

  if (provider === 'openrouter') {
    const envFallbackRaw =
      role === 'execution'
        ? process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS
        : process.env.OPENROUTER_FALLBACK_EVALUATION_MODELS;
    const candidates = getOpenRouterCandidateModels(
      model,
      role,
      fallbackModels,
      envFallbackRaw
    );
    return createOpenAICompatibleProvider({
      providerName: 'openrouter',
      endpoint: OPENROUTER_URL,
      model,
      apiKey: process.env.OPENROUTER_API_KEY,
      requiresApiKey: true,
      missingApiKeyMessage: 'OPENROUTER_API_KEY is not configured',
      headers: {
        'HTTP-Referer': 'https://gitforprompts.vercel.app',
        'X-Title': 'Git for Prompts',
      },
      timeoutMs,
      fallbackModels: pinned ? undefined : candidates,
      retryOn429And5xx: !pinned,
      max429Retries: pinned ? 3 : 0,
      beforeFetch,
      signal,
    });
  }

  return createOpenAICompatibleProvider({
    providerName: 'ollama',
    endpoint: resolveOllamaChatCompletionsUrl(),
    model,
    requiresApiKey: false,
    timeoutMs,
    beforeFetch,
    signal,
  });
}

/**
 * Create separate execution and evaluation (judge) providers from env + optional overrides.
 */
export function createEvalProviders(
  overrides?: ProviderOverrides,
  bundle?: PromptBundle | null,
  request?: Pick<CreateAIProviderOptions, 'beforeFetch' | 'signal'>,
): {
  execProvider: AIProvider;
  judgeProvider: AIProvider;
  config: EvalProviderConfig;
} {
  const config = resolveEvalProviderConfig(overrides, bundle);
  const execProvider = createAIProvider({
    provider: config.exec.provider,
    model: config.exec.model,
    role: 'execution',
    pinned: true,
    ...request,
  });
  const judgeProvider = createAIProvider({
    provider: config.judge.provider,
    model: config.judge.model,
    role: 'evaluation',
    pinned: true,
    ...request,
  });

  return { execProvider, judgeProvider, config };
}
