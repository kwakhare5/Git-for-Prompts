/**
 * Providers — native fetch-based AIProvider implementations for Groq, OpenRouter, and Ollama.
 *
 * Delegates HTTP execution to `@gfp/core`'s `createOpenAICompatibleProvider` so
 * request shaping, OpenRouter fallbacks, tool-call outputs, token extraction,
 * and timeouts match the web runner.
 */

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
import type { GfpConfig } from './config.js';

export type SupportedProvider = 'groq' | 'openrouter' | 'ollama';

export const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
export const DEFAULT_OLLAMA_MODEL = 'llama3.2';

export interface ProviderFlags {
  provider?: string;
  model?: string;
  apiKey?: string;
  judgeProvider?: string;
  judgeModel?: string;
  judgeApiKey?: string;
}

export interface ProviderSpec {
  providerName: SupportedProvider;
  model: string;
  apiKey: string | undefined;
  endpoint: string;
  requiresApiKey: boolean;
}

export interface ResolvedEvalProviders {
  execSpec: ProviderSpec;
  judgeSpec: ProviderSpec;
  execProvider: AIProvider;
  judgeProvider: AIProvider;
}

export function normalizeProviderName(raw: string): SupportedProvider {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'groq' || normalized === 'openrouter' || normalized === 'ollama') {
    return normalized;
  }
  throw new Error(
    `Unsupported provider "${raw}". Supported providers: groq, openrouter, ollama.`
  );
}

export function getDefaultModelForProvider(
  provider: SupportedProvider,
  role: 'exec' | 'judge'
): string {
  switch (provider) {
    case 'groq':
      return role === 'judge' ? DEFAULT_GROQ_EVALUATION_MODEL : DEFAULT_GROQ_EXECUTION_MODEL;
    case 'openrouter':
      return role === 'judge'
        ? DEFAULT_OPENROUTER_EVALUATION_MODEL
        : DEFAULT_OPENROUTER_EXECUTION_MODEL;
    case 'ollama':
      return DEFAULT_OLLAMA_MODEL;
  }
}

export function getEnvApiKeyForProvider(provider: SupportedProvider): string | undefined {
  if (provider === 'groq') return process.env.GROQ_API_KEY || undefined;
  if (provider === 'openrouter') return process.env.OPENROUTER_API_KEY || undefined;
  return undefined;
}

export function getApiKeyEnvVarName(provider: SupportedProvider): string | null {
  if (provider === 'groq') return 'GROQ_API_KEY';
  if (provider === 'openrouter') return 'OPENROUTER_API_KEY';
  return null;
}

export function getProviderEndpoint(provider: SupportedProvider): string {
  if (provider === 'groq') return GROQ_URL;
  if (provider === 'openrouter') return OPENROUTER_URL;
  const baseUrl = (process.env.OLLAMA_BASE_URL || DEFAULT_OLLAMA_BASE_URL).replace(/\/+$/, '');
  const normalizedBase = baseUrl.replace(/\/v1$/i, '');
  return `${normalizedBase}/v1/chat/completions`;
}

export function assertProviderCredentials(spec: ProviderSpec, role: 'execution' | 'judge'): void {
  if (!spec.requiresApiKey) return;
  if (spec.apiKey && spec.apiKey.trim().length > 0) return;

  const envVar = getApiKeyEnvVarName(spec.providerName);
  const flag = role === 'judge' ? '--judge-api-key' : '--api-key';
  throw new Error(
    `Missing API key for ${role} provider "${spec.providerName}". Pass ${flag} or set ${envVar}.`
  );
}

export function createFetchAIProvider(
  spec: ProviderSpec,
  role: 'execution' | 'judge' = 'execution'
): AIProvider {
  const isOpenRouter = spec.providerName === 'openrouter';
  const fallbackRole = role === 'judge' ? 'evaluation' : 'execution';
  const envFallbackRaw =
    role === 'judge'
      ? process.env.OPENROUTER_FALLBACK_EVALUATION_MODELS
      : process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS;
  const fallbackModels = isOpenRouter
    ? getOpenRouterCandidateModels(spec.model, fallbackRole, undefined, envFallbackRaw)
    : undefined;

  return createOpenAICompatibleProvider({
    providerName: spec.providerName,
    endpoint: spec.endpoint,
    model: spec.model,
    apiKey: spec.apiKey,
    requiresApiKey: spec.requiresApiKey,
    headers: isOpenRouter
      ? {
          'HTTP-Referer': 'https://gitforprompts.vercel.app',
          'X-Title': 'Git for Prompts',
        }
      : undefined,
    timeoutMs: DEFAULT_AI_TIMEOUT_MS,
    fallbackModels,
    retryOn429And5xx: isOpenRouter,
    max429Retries: spec.providerName === 'groq' ? 3 : 0,
    maxRetryDelayMs: 30_000,
    onBeforeRequest: () => assertProviderCredentials(spec, role),
  });
}

function nonEmpty(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Resolve separate execution and judge providers from CLI flags, environment variables,
 * and config defaults. Judge defaults to execution provider/model only when no
 * separate judge provider or model is configured.
 */
export function resolveExecAndJudgeProviders(
  options: ProviderFlags = {},
  config: Partial<GfpConfig> = {}
): ResolvedEvalProviders {
  const execProviderName = normalizeProviderName(
    nonEmpty(options.provider) ?? nonEmpty(config.defaultProvider) ?? 'groq'
  );
  const execModel =
    nonEmpty(options.model) ??
    nonEmpty(process.env.EXECUTION_MODEL) ??
    nonEmpty(config.defaultModel) ??
    getDefaultModelForProvider(execProviderName, 'exec');
  const execApiKey = nonEmpty(options.apiKey) ?? getEnvApiKeyForProvider(execProviderName);

  const explicitJudgeProvider =
    nonEmpty(options.judgeProvider) ?? nonEmpty(config.defaultJudgeProvider);
  const judgeProviderName = explicitJudgeProvider
    ? normalizeProviderName(explicitJudgeProvider)
    : execProviderName;

  const explicitJudgeModel =
    nonEmpty(options.judgeModel) ??
    nonEmpty(process.env.EVALUATION_MODEL) ??
    nonEmpty(config.defaultJudgeModel);

  const judgeModel =
    explicitJudgeModel ??
    (judgeProviderName === execProviderName
      ? execModel
      : getDefaultModelForProvider(judgeProviderName, 'judge'));

  const judgeApiKey =
    nonEmpty(options.judgeApiKey) ??
    (judgeProviderName === execProviderName ? nonEmpty(options.apiKey) : undefined) ??
    getEnvApiKeyForProvider(judgeProviderName);

  const execSpec: ProviderSpec = {
    providerName: execProviderName,
    model: execModel,
    apiKey: execApiKey,
    endpoint: getProviderEndpoint(execProviderName),
    requiresApiKey: execProviderName !== 'ollama',
  };

  const judgeSpec: ProviderSpec = {
    providerName: judgeProviderName,
    model: judgeModel,
    apiKey: judgeApiKey,
    endpoint: getProviderEndpoint(judgeProviderName),
    requiresApiKey: judgeProviderName !== 'ollama',
  };

  return {
    execSpec,
    judgeSpec,
    execProvider: createFetchAIProvider(execSpec, 'execution'),
    judgeProvider: createFetchAIProvider(judgeSpec, 'judge'),
  };
}
