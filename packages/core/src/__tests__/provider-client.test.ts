import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertProviderApiKey,
  normalizeOllamaChatUrl,
} from '../ai-config.js';
import {
  createOpenAICompatibleProvider,
  ProviderDailyQuotaError,
  type EvaluationQuota,
} from '../provider-client.js';

afterEach(() => vi.unstubAllGlobals());

describe('@gfp/core provider helpers & client', () => {
  describe('ai-config shared helpers', () => {
    it('normalizes Ollama URLs by stripping trailing slashes and /v1', () => {
      expect(normalizeOllamaChatUrl()).toBe('http://localhost:11434/v1/chat/completions');
      expect(normalizeOllamaChatUrl('  ')).toBe('http://localhost:11434/v1/chat/completions');
      expect(normalizeOllamaChatUrl('http://127.0.0.1:11434/')).toBe(
        'http://127.0.0.1:11434/v1/chat/completions'
      );
      expect(normalizeOllamaChatUrl('http://127.0.0.1:11434/v1/')).toBe(
        'http://127.0.0.1:11434/v1/chat/completions'
      );
      expect(normalizeOllamaChatUrl(undefined, 'http://ollama.local:11434/v1')).toBe(
        'http://ollama.local:11434/v1/chat/completions'
      );
    });

    it('validates provider API keys cleanly', () => {
      expect(() => assertProviderApiKey('groq', {})).toThrow('GROQ_API_KEY is not configured');
      expect(() => assertProviderApiKey('groq', { GROQ_API_KEY: '   ' })).toThrow(
        'GROQ_API_KEY is not configured'
      );
      expect(() => assertProviderApiKey('openrouter', {})).toThrow(
        'OPENROUTER_API_KEY is not configured'
      );
      expect(() => assertProviderApiKey('groq', { GROQ_API_KEY: 'gsk_test' })).not.toThrow();
      expect(() =>
        assertProviderApiKey('openrouter', { OPENROUTER_API_KEY: 'sk-or-test' })
      ).not.toThrow();
      expect(() => assertProviderApiKey('ollama', {})).not.toThrow();
    });
  });

  describe('createOpenAICompatibleProvider', () => {
    it('checks the dispatch deadline after preparing the HTTP request', async () => {
      const fetch = vi.fn(async () =>
        Response.json({
          choices: [{ message: { content: 'answer' } }],
        })
      );
      vi.stubGlobal('fetch', fetch);
      let expired = false;
      const provider = createOpenAICompatibleProvider({
        providerName: 'fixture',
        endpoint: 'https://provider.invalid/v1/chat/completions',
        model: 'fixture-model',
        beforeFetch: async () => () => {
          if (expired) throw new Error('Evaluation lease expired');
        },
      });

      await expect(
        provider.generate({
          get userPrompt() {
            expired = true;
            return 'hello';
          },
        })
      ).rejects.toThrow('Evaluation lease expired');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('shapes request body for a single pinned model without tools', async () => {
      let capturedBody: Record<string, unknown> | undefined;
      const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return Response.json({
          model: 'pinned-model',
          choices: [{ message: { content: '{"ok":true}' } }],
          usage: { prompt_tokens: 12, completion_tokens: 4 },
        });
      });
      vi.stubGlobal('fetch', fetch);

      const provider = createOpenAICompatibleProvider({
        providerName: 'groq',
        endpoint: 'https://provider.invalid/v1/chat/completions',
        model: 'pinned-model',
        apiKey: 'secret',
        requiresApiKey: true,
      });

      const res = await provider.generate({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        temperature: 0.3,
        maxTokens: 256,
        topP: 0.8,
        responseFormat: { type: 'json_object' },
      });

      expect(res.text).toBe('{"ok":true}');
      expect(res.model).toBe('pinned-model');
      expect(res.tokensIn).toBe(12);
      expect(res.tokensOut).toBe(4);
      expect(capturedBody).toEqual({
        model: 'pinned-model',
        messages: [
          { role: 'system', content: 'sys' },
          { role: 'user', content: 'usr' },
        ],
        temperature: 0.3,
        max_tokens: 256,
        top_p: 0.8,
        response_format: { type: 'json_object' },
      });
      expect(capturedBody).not.toHaveProperty('tools');
    });

    it('retries transient 429 up to max429Retries and succeeds', async () => {
      let calls = 0;
      const fetch = vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          return new Response(JSON.stringify({ error: { message: 'rate limit' } }), {
            status: 429,
            headers: { 'retry-after': '0' },
          });
        }
        return Response.json({
          choices: [{ message: { content: 'recovered' } }],
        });
      });
      vi.stubGlobal('fetch', fetch);

      const provider = createOpenAICompatibleProvider({
        providerName: 'groq',
        endpoint: 'https://provider.invalid/v1/chat/completions',
        model: 'pinned-model',
        max429Retries: 1,
        maxRetryDelayMs: 500,
      });

      const res = await provider.generate({ userPrompt: 'hi' });
      expect(calls).toBe(2);
      expect(res.text).toBe('recovered');
    });

    it('throws ProviderDailyQuotaError immediately on daily quota without retrying', async () => {
      const fetch = vi.fn(async () =>
        new Response(JSON.stringify({ error: { message: 'Daily quota limit exceeded (TPD)' } }), {
          status: 429,
        })
      );
      vi.stubGlobal('fetch', fetch);

      const quota: EvaluationQuota = {};
      const provider = createOpenAICompatibleProvider({
        providerName: 'groq',
        endpoint: 'https://provider.invalid/v1/chat/completions',
        model: 'pinned-model',
        max429Retries: 3,
      });

      await expect(provider.generate({ userPrompt: 'hi' }, quota)).rejects.toBeInstanceOf(
        ProviderDailyQuotaError
      );
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(quota.error).toBeInstanceOf(ProviderDailyQuotaError);
    });
  });
});
