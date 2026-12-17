import { z } from 'zod/v4';
import { DEFAULT_GROQ_EXECUTION_MODEL } from './ai-config.js';

export const modelConfigSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2).default(0.7),
  topP: z.number().min(0).max(1).optional(),
  maxTokens: z.number().int().positive().optional(),
});

export const responseFormatSchema = z.object({
  type: z.enum(['text', 'json_object', 'json_schema']),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export const promptBundleSchema = z.object({
  systemPrompt: z.string().nullable().default(null),
  userTemplate: z.string().min(1),
  modelConfig: modelConfigSchema,
  responseFormat: responseFormatSchema.optional(),
});

export type ModelConfig = z.infer<typeof modelConfigSchema>;
export type ResponseFormat = z.infer<typeof responseFormatSchema>;
export type PromptBundle = z.infer<typeof promptBundleSchema>;

/**
 * Validate and parse an unknown input into a PromptBundle.
 * Strips unknown fields. Throws ZodError on invalid input.
 */
export function validateBundle(input: unknown): PromptBundle {
  return promptBundleSchema.parse(input);
}

/**
 * Wrap plain prompt text in a PromptBundle with default Groq model config.
 */
export function wrapTextAsBundle(
  content: string,
  modelConfig?: Partial<ModelConfig>
): PromptBundle {
  return {
    systemPrompt: null,
    userTemplate: content,
    modelConfig: {
      provider: 'groq',
      model: DEFAULT_GROQ_EXECUTION_MODEL,
      temperature: 0.7,
      ...modelConfig,
    },
  };
}
