'use server';

import { revalidatePath } from 'next/cache';
import { createPromptRecord, deletePromptRecord } from '@/db/queries';
import { handleActionError } from '@/lib/action-error';
import { getAuthUserId } from '@/lib/auth';
import { createPromptSchema, deletePromptSchema } from '@/lib/validations';

export async function createPrompt(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = createPromptSchema.parse(input);
    const prompt = await createPromptRecord(userId, validated);

    revalidatePath('/dashboard');
    return prompt;
  } catch (err) {
    handleActionError(err, 'Failed to create prompt');
  }
}

export async function deletePrompt(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const { promptId } = deletePromptSchema.parse(input);
    await deletePromptRecord(userId, promptId);

    revalidatePath('/dashboard');
    return { success: true };
  } catch (err) {
    handleActionError(err, 'Failed to delete prompt');
  }
}
