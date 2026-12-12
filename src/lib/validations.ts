import { z } from 'zod';
import { promptBundleSchema } from '@gfp/core';

export const createPromptSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().max(1000).optional(),
});

export type CreatePromptInput = z.infer<typeof createPromptSchema>;

export const deletePromptSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
});

export const createVersionSchema = z
  .object({
    promptId: z.string().uuid('Invalid prompt ID'),
    content: z.string().optional(),
    bundle: promptBundleSchema.optional(),
    commitMessage: z.string().max(500).optional(),
  })
  .refine((data) => Boolean(data.content || data.bundle), {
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

export const deleteTestCaseSchema = z.object({
  testCaseId: z.string().uuid('Invalid test case ID'),
});
