export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export const DEFAULT_GROQ_EXECUTION_MODEL = 'openai/gpt-oss-20b';
const DEFAULT_GROQ_EVALUATION_MODEL = DEFAULT_GROQ_EXECUTION_MODEL;

export const DEFAULT_OPENROUTER_EXECUTION_MODEL = 'google/gemma-4-26b-a4b-it:free';
export const DEFAULT_OPENROUTER_EVALUATION_MODEL = DEFAULT_OPENROUTER_EXECUTION_MODEL;

export const OPENROUTER_HEADERS = {
  'HTTP-Referer': 'https://gitforprompts.vercel.app',
  'X-Title': 'Git for Prompts',
} as const;

export const DEFAULT_AI_TIMEOUT_MS = 30_000;
export const DEFAULT_MAX_CONCURRENT_TESTS = 10;

export const SUPPORTED_PROVIDERS = ['groq', 'openrouter', 'ollama'] as const;
export type SupportedProvider = (typeof SUPPORTED_PROVIDERS)[number];
export type ModelEndpoint = { provider: SupportedProvider; model: string };
export type EvalModelConfig = { exec: ModelEndpoint; judge: ModelEndpoint };

type EndpointSettings = { provider?: string; model?: string };

function parseProviderName(raw: string): SupportedProvider {
  const name = raw.trim().toLowerCase();
  const provider = SUPPORTED_PROVIDERS.find((supported) => supported === name);
  if (!provider) {
    throw new Error(`Unsupported provider "${raw}". Supported providers: ${SUPPORTED_PROVIDERS.join(', ')}.`);
  }
  return provider;
}

function defaultModel(provider: SupportedProvider, role: 'execution' | 'evaluation'): string {
  if (provider === 'ollama') return 'llama3.2';
  if (provider === 'groq') {
    return role === 'execution' ? DEFAULT_GROQ_EXECUTION_MODEL : DEFAULT_GROQ_EVALUATION_MODEL;
  }
  return role === 'execution' ? DEFAULT_OPENROUTER_EXECUTION_MODEL : DEFAULT_OPENROUTER_EVALUATION_MODEL;
}

function resolveEndpoint(
  choices: EndpointSettings[],
  fallback: SupportedProvider,
  role: 'execution' | 'evaluation',
  ollamaModel?: string
): ModelEndpoint {
  const chosenProvider = choices.find((choice) => choice.provider?.trim())?.provider;
  const provider = chosenProvider ? parseProviderName(chosenProvider) : fallback;

  for (const choice of choices) {
    if (choice.provider?.trim() && choice.provider.trim().toLowerCase() !== provider) continue;
    const model = choice.model?.trim();
    if (!model) continue;
    if (modelIdentity({ provider, model }).length > 255) {
      throw new Error(`The ${role} model identifier is too long to record its provider.`);
    }
    return { provider, model };
  }

  const model = (provider === 'ollama' && ollamaModel?.trim()) || defaultModel(provider, role);
  if (modelIdentity({ provider, model }).length > 255) {
    throw new Error(`The ${role} model identifier is too long to record its provider.`);
  }
  return { provider, model };
}

/** Explicit settings take precedence over a saved version, environment, and CLI defaults. */
export function resolveEvalModels(options: {
  exec?: EndpointSettings;
  judge?: EndpointSettings;
  saved?: EndpointSettings | null;
  env?: Record<string, string | undefined>;
  defaultExec?: EndpointSettings;
  defaultJudge?: EndpointSettings;
} = {}): EvalModelConfig {
  const { exec = {}, judge = {}, saved, env = {}, defaultExec = {}, defaultJudge = {} } = options;
  const execution = resolveEndpoint([
    exec,
    saved ?? {},
    { provider: env.EXECUTION_PROVIDER, model: env.EXECUTION_MODEL },
    defaultExec,
  ], 'groq', 'execution', env.OLLAMA_MODEL);

  const judgeChoices = [
    judge,
    { provider: env.EVALUATION_PROVIDER, model: env.EVALUATION_MODEL },
    defaultJudge,
  ];
  const evaluation = judgeChoices.some((choice) => choice.provider?.trim() || choice.model?.trim())
    ? resolveEndpoint(judgeChoices, execution.provider, 'evaluation', env.OLLAMA_MODEL)
    : execution;

  return { exec: execution, judge: evaluation };
}

export function modelIdentity(endpoint: ModelEndpoint): string {
  const { provider, model } = endpoint;
  const usesImplicitTag = provider === 'ollama' && !model.slice(model.lastIndexOf('/') + 1).includes(':');
  return `${provider}/${model}${usesImplicitTag ? ':latest' : ''}`;
}

export function assertSameEvalModels(configs: readonly EvalModelConfig[], overrideHint: string): void {
  const [first, ...rest] = configs;
  if (first && rest.some(({ exec, judge }) =>
    modelIdentity(exec) !== modelIdentity(first.exec) ||
    modelIdentity(judge) !== modelIdentity(first.judge)
  )) {
    throw new Error(`These versions resolve to different execution or judge settings. ${overrideHint}`);
  }
}

/** Normalize an Ollama base URL into a `/v1/chat/completions` endpoint URL. */
export function normalizeOllamaChatUrl(
  baseUrl?: string,
  fallbackBaseUrl = 'http://localhost:11434'
): string {
  const raw = (baseUrl?.trim() || fallbackBaseUrl).replace(/\/+$/, '');
  const base = raw.replace(/\/v1$/i, '');
  return `${base}/v1/chat/completions`;
}

/** Assert that required API key environment variables are configured for a provider. */
export function assertProviderApiKey(
  provider: SupportedProvider,
  env: Record<string, string | undefined>
): void {
  if (provider === 'groq' && !env.GROQ_API_KEY?.trim()) {
    throw new Error('GROQ_API_KEY is not configured');
  }
  if (provider === 'openrouter' && !env.OPENROUTER_API_KEY?.trim()) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }
}
