import { z } from 'zod';
import { promptBundleSchema } from '@gfp/core';

export const createPromptSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  description: z.string().max(1000).optional(),
});

export const deletePromptSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
});

export const createVersionSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  bundle: promptBundleSchema,
  commitMessage: z.string().max(500).optional(),
});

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

export const bulkImportTestCasesSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  testCases: z
    .array(
      z.object({
        name: z.string().min(1, 'Test case name is required').max(255),
        inputText: z.string().min(1, 'Input text is required'),
        expectedCriteria: z.string().min(1, 'Expected criteria is required'),
      })
    )
    .min(1, 'At least one test case is required')
    .max(500, 'Cannot import more than 500 test cases at once'),
});

export const splitTestCasesSchema = z.object({
  promptId: z.string().uuid('Invalid prompt ID'),
  seed: z.number().finite().optional(),
  force: z.boolean().optional(),
});

export const deleteTestCaseSchema = z.object({
  testCaseId: z.string().uuid('Invalid test case ID'),
});

export const saveHumanLabelSchema = z.object({
  attemptId: z.string().uuid('Invalid attempt ID'),
  label: z.enum(['pass', 'fail']),
  promptId: z.string().uuid('Invalid prompt ID'),
});
