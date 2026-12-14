'use server';

import { revalidatePath } from 'next/cache';
import {
  bulkCreateTestCases,
  createTestCaseRecord,
  deleteTestCaseRecord,
  splitTestCasesRecord,
} from '@/db/queries';
import { handleActionError } from '@/lib/action-error';
import { getAuthUserId } from '@/lib/auth';
import {
  bulkImportTestCasesSchema,
  createTestCaseSchema,
  deleteTestCaseSchema,
  splitTestCasesSchema,
} from '@/lib/validations';

function revalidatePromptTestPaths(promptId: string): void {
  revalidatePath(`/dashboard/prompts/${promptId}`);
  revalidatePath(`/dashboard/prompts/${promptId}/tests`);
}

export async function createTestCase(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = createTestCaseSchema.parse(input);
    const created = await createTestCaseRecord(userId, {
      promptId: validated.promptId,
      name: validated.name,
      inputText: validated.inputText,
      expectedCriteria: validated.expectedCriteria,
      split: 'dev',
    });

    revalidatePromptTestPaths(validated.promptId);
    return created;
  } catch (err) {
    handleActionError(err, 'Failed to create test case');
  }
}

export async function bulkImportTestCases(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = bulkImportTestCasesSchema.parse(input);
    const created = await bulkCreateTestCases(
      userId,
      validated.testCases.map((tc) => ({
        promptId: validated.promptId,
        name: tc.name,
        inputText: tc.inputText,
        expectedCriteria: tc.expectedCriteria,
        split: 'dev',
      }))
    );

    revalidatePromptTestPaths(validated.promptId);
    return created;
  } catch (err) {
    handleActionError(err, 'Failed to import test cases');
  }
}

export async function splitTestCases(input: unknown): Promise<{
  devCount: number;
  heldOutCount: number;
  total: number;
}> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = splitTestCasesSchema.parse(input);
    const result = await splitTestCasesRecord(userId, {
      promptId: validated.promptId,
      seed: validated.seed,
      force: validated.force,
    });

    revalidatePromptTestPaths(validated.promptId);
    return result;
  } catch (err) {
    handleActionError(err, 'Failed to split test cases');
  }
}

export async function deleteTestCase(input: unknown): Promise<{ success: true }> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = deleteTestCaseSchema.parse(input);
    const { promptId } = await deleteTestCaseRecord(userId, validated.testCaseId);

    revalidatePromptTestPaths(promptId);
    return { success: true };
  } catch (err) {
    handleActionError(err, 'Failed to delete test case');
  }
}
