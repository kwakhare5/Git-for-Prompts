import { afterEach, expect, it, vi } from 'vitest';
import { createOpenAICompatibleProvider } from '../provider-client.js';

afterEach(() => vi.unstubAllGlobals());

it('checks the dispatch deadline after preparing the HTTP request', async () => {
  const fetch = vi.fn(async () => Response.json({
    choices: [{ message: { content: 'answer' } }],
  }));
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

  await expect(provider.generate({
    get userPrompt() {
      expired = true;
      return 'hello';
    },
  })).rejects.toThrow('Evaluation lease expired');
  expect(fetch).not.toHaveBeenCalled();
});
