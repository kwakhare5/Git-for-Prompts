import type { PromptBundle } from './bundle.js';

export class ProviderDailyQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderDailyQuotaError';
  }
}

/** Shared by all execution and judge calls in one command/request. */
export type EvaluationQuota = { error?: ProviderDailyQuotaError };

export type AIResponse = {
  text: string;
  model: string;
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
};

export type AIExecuteParams = {
  systemPrompt?: string | null;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  responseFormat?: PromptBundle['responseFormat'];
};

export type AIProvider = {
  generate(params: AIExecuteParams, quota?: EvaluationQuota): Promise<AIResponse>;
};
