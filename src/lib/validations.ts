import { z } from 'zod';
import { promptBundleSchema } from '@gfp/core';

export const createPromptSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().max(1000).optional(),
});

export const updatePromptSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255).optional(),
  description: z.string().max(1000).optional(),
});

export type CreatePromptInput = z.infer<typeof createPromptSchema>;

export const deletePromptSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
});

const createVersionBaseSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  content: z.string().optional(),
  bundle: promptBundleSchema.optional(),
  commitMessage: z.string().max(500).optional(),
});

const requireContentOrBundle = (data: { content?: string; bundle?: unknown }) =>
  Boolean(data.content || data.bundle);

export const createVersionSchema = createVersionBaseSchema.refine(requireContentOrBundle, {
  message: 'Either content or bundle is required',
});

export const createVersionApiSchema = createVersionBaseSchema
  .extend({ content: z.string().max(100_000).optional() })
  .refine(requireContentOrBundle, {
    message: 'Either content or bundle is required',
  });

export type CreateVersionInput = z.infer<typeof createVersionSchema>;

export const restoreVersionSchema = z.object({
  versionId: z.string().uuid('Invalid version ID'),
  promptId: z.string().uuid('Invalid prompt ID'),
});

export const createTestCaseSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  name: z.string().min(1, 'Test case name is required').max(255),
  inputText: z.string().min(1, 'Input text is required'),
  expectedCriteria: z.string().min(1, 'Expected criteria is required'),
});

export const runTestsSchema = z.object({
  versionId: z.string().uuid('Invalid version ID'),
});

export const runComparisonSchema = z.object({
  versionIdA: z.string().uuid('Invalid version ID for A'),
  versionIdB: z.string().uuid('Invalid version ID for B'),
});

export const deleteTestCaseSchema = z.object({
  testCaseId: z.string().uuid('Invalid test case ID'),
});

export const createApiKeySchema = z.object({
  name: z.string().min(1, 'Key name is required').max(255),
  expiresAt: z.string().datetime().optional().nullable(),
  scopes: z.array(z.enum(['prompts:read', 'prompts:write', 'versions:write'])).optional(),
});

export const deleteApiKeySchema = z.object({
  id: z.string().uuid(),
});

export const createWebhookSchema = z.object({
  url: z.string().url('Must be a valid URL').max(2048),
  promptId: z.string().uuid().optional(),
  label: z.string().max(255).optional(),
});

export const deleteWebhookSchema = z.object({
  webhookId: z.string().uuid('Invalid webhook ID'),
});
