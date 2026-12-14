import { z } from 'zod';
import {
  assertProviderApiKey,
  createOpenAICompatibleProvider,
  GROQ_URL,
  normalizeOllamaChatUrl,
  OPENROUTER_HEADERS,
  OPENROUTER_URL,
  resolveEvalModels,
  SUPPORTED_PROVIDERS,
  type AIProvider,
  type EvalModelConfig,
  type PromptBundle,
  type SupportedProvider,
} from '@gfp/core';

export type { SupportedProvider };
export type EvalProviderConfig = EvalModelConfig;

export interface ProviderOverrides {
  execProvider?: SupportedProvider;
  execModel?: string;
  judgeProvider?: SupportedProvider;
  judgeModel?: string;
}

export const providerOverrideSchema = z.object({
  execProvider: z.enum(SUPPORTED_PROVIDERS).optional(),
  execModel: z.string().trim().min(1).max(255).optional(),
  judgeProvider: z.enum(SUPPORTED_PROVIDERS).optional(),
  judgeModel: z.string().trim().min(1).max(255).optional(),
});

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
    assertProviderApiKey(config[role].provider, process.env);
  }
}

interface ProviderRequestOptions {
  beforeFetch?: () => Promise<(() => void) | void>;
  signal?: AbortSignal;
}

function createAIProvider(
  options: ProviderRequestOptions & {
    provider: SupportedProvider;
    model: string;
  }
): AIProvider {
  const {
    provider,
    model,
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
      max429Retries: 3,
      beforeFetch,
      signal,
    });
  }

  if (provider === 'openrouter') {
    return createOpenAICompatibleProvider({
      providerName: 'openrouter',
      endpoint: OPENROUTER_URL,
      model,
      apiKey: process.env.OPENROUTER_API_KEY,
      requiresApiKey: true,
      missingApiKeyMessage: 'OPENROUTER_API_KEY is not configured',
      headers: OPENROUTER_HEADERS,
      max429Retries: 3,
      beforeFetch,
      signal,
    });
  }

  return createOpenAICompatibleProvider({
    providerName: 'ollama',
    endpoint: normalizeOllamaChatUrl(process.env.OLLAMA_BASE_URL),
    model,
    requiresApiKey: false,
    beforeFetch,
    signal,
  });
}

export function createEvalProviders(
  overrides?: ProviderOverrides,
  bundle?: PromptBundle | null,
  request?: ProviderRequestOptions
): {
  execProvider: AIProvider;
  judgeProvider: AIProvider;
  config: EvalProviderConfig;
} {
  const config = resolveEvalProviderConfig(overrides, bundle);
  const execProvider = createAIProvider({
    provider: config.exec.provider,
    model: config.exec.model,
    ...request,
  });
  const judgeProvider = createAIProvider({
    provider: config.judge.provider,
    model: config.judge.model,
    ...request,
  });

  return { execProvider, judgeProvider, config };
}
