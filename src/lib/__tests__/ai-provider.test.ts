import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EVALUATION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  GROQ_URL,
  OPENROUTER_URL,
} from '@gfp/core';
import {
  createAIProvider,
  createEvalProviders,
  resolveEvalProviderConfig,
} from '../ai-provider';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AI Provider & Exec/Judge Config Separation', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.EXECUTION_PROVIDER;
    delete process.env.EXECUTION_MODEL;
    delete process.env.EVALUATION_PROVIDER;
    delete process.env.EVALUATION_MODEL;
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.OLLAMA_MODEL;
    delete process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS;
    delete process.env.OPENROUTER_FALLBACK_EVALUATION_MODELS;
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('resolveEvalProviderConfig', () => {
    it('defaults judge to execution provider/model when no separate evaluation config is set', () => {
      process.env.EXECUTION_PROVIDER = 'openrouter';
      process.env.EXECUTION_MODEL = 'custom/exec-model';

      const config = resolveEvalProviderConfig();
      expect(config).toEqual({
        exec: { provider: 'openrouter', model: 'custom/exec-model' },
        judge: { provider: 'openrouter', model: 'custom/exec-model' },
      });
    });

    it('separates execution and evaluation providers/models from env vars', () => {
      process.env.EXECUTION_PROVIDER = 'groq';
      process.env.EXECUTION_MODEL = 'llama-3.1-8b-instant';
      process.env.EVALUATION_PROVIDER = 'openrouter';
      process.env.EVALUATION_MODEL = 'anthropic/claude-3.5-haiku';

      const config = resolveEvalProviderConfig();
      expect(config).toEqual({
        exec: { provider: 'groq', model: 'llama-3.1-8b-instant' },
        judge: { provider: 'openrouter', model: 'anthropic/claude-3.5-haiku' },
      });
    });

    it('uses evaluation default model when EVALUATION_PROVIDER differs without EVALUATION_MODEL', () => {
      process.env.EXECUTION_PROVIDER = 'groq';
      process.env.EVALUATION_PROVIDER = 'openrouter';

      const config = resolveEvalProviderConfig();
      expect(config).toEqual({
        exec: { provider: 'groq', model: DEFAULT_GROQ_EXECUTION_MODEL },
        judge: { provider: 'openrouter', model: DEFAULT_OPENROUTER_EVALUATION_MODEL },
      });
    });

    it('applies per-request overrides over environment variables', () => {
      process.env.EXECUTION_PROVIDER = 'groq';
      process.env.EVALUATION_PROVIDER = 'openrouter';

      const config = resolveEvalProviderConfig({
        execProvider: 'ollama',
        execModel: 'qwen2.5:7b',
        judgeModel: 'custom/judge',
      });

      expect(config).toEqual({
        exec: { provider: 'ollama', model: 'qwen2.5:7b' },
        judge: { provider: 'openrouter', model: 'custom/judge' },
      });
    });
  });

  describe('Groq provider', () => {
    it('calls Groq chat completions endpoint and returns tokens and duration', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse({
          model: 'llama-3.3-70b-versatile',
          choices: [{ message: { content: '{"items":[]}' } }],
          usage: { prompt_tokens: 42, completion_tokens: 18 },
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const provider = createAIProvider({
        provider: 'groq',
        model: DEFAULT_GROQ_EXECUTION_MODEL,
      });

      const res = await provider.generate({
        systemPrompt: 'Extract order',
        userPrompt: '2 kg onions',
        temperature: 0.2,
        maxTokens: 256,
        responseFormat: { type: 'json_object' },
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(GROQ_URL);
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-groq-key');

      const sentBody = JSON.parse(init.body as string) as Record<string, unknown>;
      expect(sentBody.model).toBe(DEFAULT_GROQ_EXECUTION_MODEL);
      expect(sentBody.temperature).toBe(0.2);
      expect(sentBody.max_tokens).toBe(256);
      expect(sentBody.response_format).toEqual({ type: 'json_object' });

      expect(res.text).toBe('{"items":[]}');
      expect(res.model).toBe('llama-3.3-70b-versatile');
      expect(res.tokensIn).toBe(42);
      expect(res.tokensOut).toBe(18);
      expect(typeof res.durationMs).toBe('number');
    });

    it('throws when GROQ_API_KEY is missing', async () => {
      delete process.env.GROQ_API_KEY;
      const provider = createAIProvider({ provider: 'groq', model: 'llama-3.3-70b-versatile' });

      await expect(provider.generate({ userPrompt: 'hi' })).rejects.toThrow(
        'GROQ_API_KEY is not configured'
      );
    });
  });

  describe('OpenRouter provider & fallbacks', () => {
    it('falls back to OPENROUTER_FALLBACK_EXECUTION_MODELS on 429 or 5xx', async () => {
      process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS = 'fallback/model-1,fallback/model-2';

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ error: { message: 'rate limited' } }, 429))
        .mockResolvedValueOnce(jsonResponse({ error: { message: 'upstream error' } }, 503))
        .mockResolvedValueOnce(
          jsonResponse({
            model: 'fallback/model-2',
            choices: [{ message: { content: 'ok from fallback' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5 },
          })
        );
      vi.stubGlobal('fetch', fetchMock);

      const provider = createAIProvider({
        provider: 'openrouter',
        model: DEFAULT_OPENROUTER_EXECUTION_MODEL,
        role: 'execution',
      });

      const res = await provider.generate({ userPrompt: 'hello' });
      expect(fetchMock).toHaveBeenCalledTimes(3);

      const firstUrl = fetchMock.mock.calls[0][0] as string;
      expect(firstUrl).toBe(OPENROUTER_URL);

      const thirdBody = JSON.parse(fetchMock.mock.calls[2][1].body as string) as {
        model: string;
      };
      expect(thirdBody.model).toBe('fallback/model-2');
      expect(res.text).toBe('ok from fallback');
      expect(res.model).toBe('fallback/model-2');
    });

    it('keeps the selected model when an evaluation provider fails', async () => {
      process.env.OPENROUTER_FALLBACK_EXECUTION_MODELS = 'fallback/model-1';
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'upstream error' } }, 503));
      vi.stubGlobal('fetch', fetchMock);

      const { execProvider } = createEvalProviders({
        execProvider: 'openrouter',
        execModel: 'selected/model',
      });

      await expect(execProvider.generate({ userPrompt: 'hello' })).rejects.toThrow(/selected\/model/);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not retry fallbacks on non-retryable 400 error', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ error: { message: 'bad request' } }, 400));
      vi.stubGlobal('fetch', fetchMock);

      const provider = createAIProvider({
        provider: 'openrouter',
        model: DEFAULT_OPENROUTER_EXECUTION_MODEL,
      });

      await expect(provider.generate({ userPrompt: 'hello' })).rejects.toThrow(
        'openrouter request failed (400)'
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Ollama provider & omitted usage', () => {
    it('calls OLLAMA_BASE_URL and returns null tokens when usage is omitted', async () => {
      process.env.OLLAMA_BASE_URL = 'http://127.0.0.1:11434/';
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse({
          model: 'llama3.2',
          choices: [{ message: { content: 'local output' } }],
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const { execProvider, judgeProvider, config } = createEvalProviders({
        execProvider: 'ollama',
        execModel: 'llama3.2',
        judgeProvider: 'groq',
        judgeModel: 'llama-3.3-70b-versatile',
      });

      expect(config.exec.provider).toBe('ollama');
      expect(config.judge.provider).toBe('groq');

      const res = await execProvider.generate({ userPrompt: 'test' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:11434/v1/chat/completions');
      expect(res.text).toBe('local output');
      expect(res.tokensIn).toBeNull();
      expect(res.tokensOut).toBeNull();
      expect(judgeProvider).toBeDefined();
    });
  });

  describe('Errors and timeouts', () => {
    it('throws timeout error when fetch aborts', async () => {
      const fetchMock = vi.fn().mockImplementation(
        (_url: string, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('The operation was aborted');
              err.name = 'AbortError';
              reject(err);
            });
          })
      );
      vi.stubGlobal('fetch', fetchMock);

      const provider = createAIProvider({
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        timeoutMs: 15,
      });

      await expect(provider.generate({ userPrompt: 'slow' })).rejects.toThrow(
        'groq request timed out after 15ms'
      );
    });

    it('throws when provider returns payload without message content', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        jsonResponse({
          model: 'llama-3.3-70b-versatile',
          choices: [{}],
        })
      );
      vi.stubGlobal('fetch', fetchMock);

      const provider = createAIProvider({
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
      });

      await expect(provider.generate({ userPrompt: 'hello' })).rejects.toThrow(
        'invalid response without message content'
      );
    });
  });
});
