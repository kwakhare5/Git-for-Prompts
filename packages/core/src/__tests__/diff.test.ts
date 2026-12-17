import { describe, it, expect } from 'vitest';
import { diffBundles } from '../diff';
import type { PromptBundle } from '../bundle';

describe('@gfp/core Diff Engine', () => {
  const baseBundle: PromptBundle = {
    systemPrompt: 'You are a customer support assistant for Acme Corp.',
    userTemplate: 'Help customer {{name}} with {{issue}}',
    modelConfig: {
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      temperature: 0.7,
      maxTokens: 1024,
    },
    responseFormat: { type: 'text' },
  };

  it('detects no changes when two bundles are identical', () => {
    const diff = diffBundles(baseBundle, { ...baseBundle });
    expect(diff.hasChanges).toBe(false);
    expect(diff.summary).toBe('No changes');
    expect(diff.fields.map((f) => f.field)).toEqual([
      'systemPrompt',
      'userTemplate',
      'modelConfig',
      'responseFormat',
    ]);
    expect(diff.fields.every((f) => f.type === 'unchanged')).toBe(true);
  });

  it('detects systemPrompt and modelConfig temperature modifications', () => {
    const updatedBundle: PromptBundle = {
      ...baseBundle,
      systemPrompt: 'You are an empathetic customer support assistant for Acme Corp.',
      modelConfig: {
        ...baseBundle.modelConfig,
        temperature: 0.2,
      },
    };

    const diff = diffBundles(baseBundle, updatedBundle);
    expect(diff.hasChanges).toBe(true);
    expect(diff.summary).toContain('systemPrompt');
    expect(diff.summary).toContain('modelConfig');

    const systemPromptDiff = diff.fields.find((f) => f.field === 'systemPrompt');
    expect(systemPromptDiff?.type).toBe('modified');
    expect(systemPromptDiff?.before).toBe(baseBundle.systemPrompt);
    expect(systemPromptDiff?.after).toBe(updatedBundle.systemPrompt);

    const modelConfigDiff = diff.fields.find((f) => f.field === 'modelConfig');
    expect(modelConfigDiff?.type).toBe('modified');
  });

  it('detects added responseFormat schema', () => {
    const updatedBundle: PromptBundle = {
      ...baseBundle,
      responseFormat: {
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: { status: { type: 'string' } },
        },
      },
    };

    const diff = diffBundles(baseBundle, updatedBundle);
    expect(diff.hasChanges).toBe(true);

    const responseFormatDiff = diff.fields.find((f) => f.field === 'responseFormat');
    expect(responseFormatDiff?.type).toBe('modified');
  });
});
