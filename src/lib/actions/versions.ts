'use server';

import { revalidatePath } from 'next/cache';
import { createVersionRecord, restoreVersionRecord } from '@/db/queries';
import { handleActionError } from '@/lib/action-error';
import { getAuthUserId } from '@/lib/auth';
import { createVersionSchema, restoreVersionSchema } from '@/lib/validations';

export async function createVersion(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = createVersionSchema.parse(input);
    const newVersion = await createVersionRecord(userId, {
      promptId: validated.promptId,
      bundle: validated.bundle,
      commitMessage: validated.commitMessage,
    });

    revalidatePath('/dashboard');
    revalidatePath(`/dashboard/prompts/${validated.promptId}`);
    return newVersion;
  } catch (err) {
    handleActionError(err, 'Failed to create version');
  }
}

export async function restoreVersion(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = restoreVersionSchema.parse(input);
    const restoredVersion = await restoreVersionRecord(userId, {
      promptId: validated.promptId,
      versionId: validated.versionId,
    });

    revalidatePath('/dashboard');
    revalidatePath(`/dashboard/prompts/${validated.promptId}`);
    return restoredVersion;
  } catch (err) {
    handleActionError(err, 'Failed to restore version');
  }
}
