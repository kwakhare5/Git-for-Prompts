/**
 * Providers — native fetch-based AIProvider implementations for Groq, OpenRouter, and Ollama.
 *
 * Zero external HTTP/SDK dependencies. Measures real durationMs and extracts token
 * usage strictly from provider responses (returning null when omitted — never fabricated).
 */

import {
  DEFAULT_AI_TIMEOUT_MS,
  DEFAULT_GROQ_EVALUATION_MODEL,
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  GROQ_URL,
  OPENROUTER_URL,
  type AIExecuteParams,
  type AIProvider,
  type AIResponse,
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

interface OpenAIChatCompletionResponse {
  model?: unknown;
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
  };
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
  return `${baseUrl}/v1/chat/completions`;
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

function buildChatMessages(params: AIExecuteParams): Array<{ role: 'system' | 'user'; content: string }> {
  const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
  if (params.systemPrompt && params.systemPrompt.length > 0) {
    messages.push({ role: 'system', content: params.systemPrompt });
  }
  messages.push({ role: 'user', content: params.userPrompt });
  return messages;
}

function parseOptionalTokenCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function createFetchAIProvider(
  spec: ProviderSpec,
  role: 'execution' | 'judge' = 'execution'
): AIProvider {
  return {
    async generate(params: AIExecuteParams): Promise<AIResponse> {
      assertProviderCredentials(spec, role);

      const payload: Record<string, unknown> = {
        model: spec.model,
        messages: buildChatMessages(params),
      };

      if (params.temperature !== undefined) payload.temperature = params.temperature;
      if (params.maxTokens !== undefined) payload.max_tokens = params.maxTokens;
      if (params.topP !== undefined) payload.top_p = params.topP;

      if (params.responseFormat) {
        if (params.responseFormat.type === 'json_object') {
          payload.response_format = { type: 'json_object' };
        } else if (params.responseFormat.type === 'json_schema' && params.responseFormat.schema) {
          payload.response_format = {
            type: 'json_schema',
            json_schema: params.responseFormat.schema,
          };
        }
      }

      if (params.tools && params.tools.length > 0) {
        payload.tools = params.tools.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        }));
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (spec.apiKey) {
        headers.Authorization = `Bearer ${spec.apiKey}`;
      }

      const startedAt = Date.now();
      const response = await fetch(spec.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(DEFAULT_AI_TIMEOUT_MS),
      });
      const durationMs = Math.max(0, Date.now() - startedAt);

      if (!response.ok) {
        let detail = '';
        try {
          detail = (await response.text()).trim();
        } catch {
          // Ignore body read failures; status code is reported below.
        }
        const suffix = detail ? `: ${detail.slice(0, 300)}` : '';
        throw new Error(`${spec.providerName} API error (${response.status})${suffix}`);
      }

      const data = (await response.json()) as OpenAIChatCompletionResponse;
      const content = data.choices?.[0]?.message?.content;
      if (typeof content !== 'string') {
        throw new Error(`${spec.providerName} returned an empty or non-text completion.`);
      }

      const responseModel =
        typeof data.model === 'string' && data.model.trim().length > 0 ? data.model : spec.model;

      return {
        text: content,
        model: responseModel,
        tokensIn: parseOptionalTokenCount(data.usage?.prompt_tokens),
        tokensOut: parseOptionalTokenCount(data.usage?.completion_tokens),
        durationMs,
      };
    },
  };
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
