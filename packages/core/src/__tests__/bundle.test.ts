import { describe, it, expect } from 'vitest';
import { wrapTextAsBundle } from '../bundle.js';

describe('@gfp/core — bundle & diff engine', () => {
  describe('bundle validation & factory helpers', () => {
    it('wraps plain text in a valid bundle with default Groq config', () => {
      const bundle = wrapTextAsBundle('Hello {{name}}, welcome!');
      expect(bundle.userTemplate).toBe('Hello {{name}}, welcome!');
      expect(bundle.systemPrompt).toBeNull();
      expect(bundle.modelConfig.provider).toBe('groq');
      expect(bundle.modelConfig.model).toBe('openai/gpt-oss-20b');
      expect(bundle.modelConfig.temperature).toBe(0.7);
    });

    it('merges custom modelConfig overrides in wrapTextAsBundle', () => {
      const bundle = wrapTextAsBundle('Summarize {{text}}', {
        provider: 'openrouter',
        model: 'google/gemma-4-26b-a4b-it:free',
        temperature: 0.2,
      });
      expect(bundle.userTemplate).toBe('Summarize {{text}}');
      expect(bundle.modelConfig.provider).toBe('openrouter');
      expect(bundle.modelConfig.model).toBe('google/gemma-4-26b-a4b-it:free');
      expect(bundle.modelConfig.temperature).toBe(0.2);
    });
  });
});
