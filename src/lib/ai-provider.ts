import { z } from 'zod';
import {
  createOpenAICompatibleProvider,
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GROQ_EVALUATION_MODEL,
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  getOpenRouterCandidateModels,
  GROQ_URL,
  OPENROUTER_URL,
  type AIProvider,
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

  if (provider === 'groq') {
    return createOpenAICompatibleProvider({
      providerName: 'groq',
      endpoint: GROQ_URL,
      model,
      apiKey: process.env.GROQ_API_KEY,
      requiresApiKey: true,
      missingApiKeyMessage: 'GROQ_API_KEY is not configured',
      timeoutMs,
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
      fallbackModels: candidates,
      retryOn429And5xx: true,
    });
  }

  return createOpenAICompatibleProvider({
    providerName: 'ollama',
    endpoint: resolveOllamaChatCompletionsUrl(),
    model,
    requiresApiKey: false,
    timeoutMs,
  });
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
