import {
  assertProviderApiKey,
  createOpenAICompatibleProvider,
  DEFAULT_AI_TIMEOUT_MS,
  GROQ_URL,
  normalizeOllamaChatUrl,
  OPENROUTER_HEADERS,
  OPENROUTER_URL,
  resolveEvalModels,
  type EvalModelConfig,
  type PromptBundle,
  type SupportedProvider,
  type AIProvider,
} from '@gfp/core';
import type { GfpConfig } from './config.js';

export type { SupportedProvider };

const DEFAULT_OLLAMA_BASE_URL = 'http://127.0.0.1:11434';

export interface ProviderFlags {
  provider?: string;
  model?: string;
  apiKey?: string;
  judgeProvider?: string;
  judgeModel?: string;
  judgeApiKey?: string;
}

interface ProviderSpec {
  providerName: SupportedProvider;
  model: string;
  apiKey: string | undefined;
  endpoint: string;
  requiresApiKey: boolean;
}

export interface ResolvedEvalProviders {
  models: EvalModelConfig;
  execSpec: ProviderSpec;
  judgeSpec: ProviderSpec;
  execProvider: AIProvider;
  judgeProvider: AIProvider;
}

function getEnvApiKeyForProvider(provider: SupportedProvider): string | undefined {
  if (provider === 'groq') return process.env.GROQ_API_KEY || undefined;
  if (provider === 'openrouter') return process.env.OPENROUTER_API_KEY || undefined;
  return undefined;
}

function getApiKeyEnvVarName(provider: SupportedProvider): string | null {
  if (provider === 'groq') return 'GROQ_API_KEY';
  if (provider === 'openrouter') return 'OPENROUTER_API_KEY';
  return null;
}

function getProviderEndpoint(provider: SupportedProvider): string {
  if (provider === 'groq') return GROQ_URL;
  if (provider === 'openrouter') return OPENROUTER_URL;
  return normalizeOllamaChatUrl(process.env.OLLAMA_BASE_URL, DEFAULT_OLLAMA_BASE_URL);
}

export function assertProviderCredentials(spec: ProviderSpec, role: 'execution' | 'judge'): void {
  if (!spec.requiresApiKey) return;
  const envVar = getApiKeyEnvVarName(spec.providerName);
  try {
    assertProviderApiKey(
      spec.providerName,
      envVar ? { [envVar]: spec.apiKey } : {}
    );
  } catch {
    const flag = role === 'judge' ? '--judge-api-key' : '--api-key';
    throw new Error(
      `Missing API key for ${role} provider "${spec.providerName}". Pass ${flag} or set ${envVar}.`
    );
  }
}

function createFetchAIProvider(
  spec: ProviderSpec,
  role: 'execution' | 'judge' = 'execution'
): AIProvider {
  const isOpenRouter = spec.providerName === 'openrouter';
  return createOpenAICompatibleProvider({
    providerName: spec.providerName,
    endpoint: spec.endpoint,
    model: spec.model,
    apiKey: spec.apiKey,
    requiresApiKey: spec.requiresApiKey,
    headers: isOpenRouter ? { ...OPENROUTER_HEADERS } : undefined,
    timeoutMs: DEFAULT_AI_TIMEOUT_MS,
    max429Retries: spec.providerName === 'ollama' ? 0 : 3,
    maxRetryDelayMs: 30_000,
    onBeforeRequest: () => assertProviderCredentials(spec, role),
  });
}

function nonEmpty(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function resolveExecAndJudgeProviders(
  options: ProviderFlags = {},
  config: Partial<GfpConfig> = {},
  bundle?: PromptBundle | null
): ResolvedEvalProviders {
  const models = resolveEvalModels({
    exec: { provider: nonEmpty(options.provider), model: nonEmpty(options.model) },
    judge: { provider: nonEmpty(options.judgeProvider), model: nonEmpty(options.judgeModel) },
    saved: bundle?.modelConfig,
    env: process.env,
    defaultExec: { provider: config.defaultProvider, model: config.defaultModel },
    defaultJudge: { provider: config.defaultJudgeProvider, model: config.defaultJudgeModel },
  });
  const { exec: { provider: execProviderName, model: execModel }, judge: { provider: judgeProviderName, model: judgeModel } } = models;
  const execApiKey = nonEmpty(options.apiKey) ?? getEnvApiKeyForProvider(execProviderName);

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
    models,
    execSpec,
    judgeSpec,
    execProvider: createFetchAIProvider(execSpec, 'execution'),
    judgeProvider: createFetchAIProvider(judgeSpec, 'judge'),
  };
}
