'use server';

import { revalidatePath } from 'next/cache';
import { getPrompt, upsertHumanLabel } from '@/db/queries';
import { handleActionError } from '@/lib/action-error';
import { getAuthUserId } from '@/lib/auth';
import { saveHumanLabelSchema } from '@/lib/validations';

export async function saveHumanLabel(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  try {
    const validated = saveHumanLabelSchema.parse(input);
    const prompt = await getPrompt(userId, validated.promptId);
    if (!prompt) {
      throw new Error('Prompt not found or access denied');
    }

    const saved = await upsertHumanLabel(
      userId,
      validated.attemptId,
      validated.label,
      validated.promptId
    );
    revalidatePath(`/dashboard/prompts/${validated.promptId}/judge-check`);
    return saved;
  } catch (err) {
    handleActionError(err, 'Failed to save label');
  }
}
