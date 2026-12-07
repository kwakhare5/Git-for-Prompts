'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getAuthUserId } from '@/lib/auth';
import { handleActionError } from '@/lib/action-error';
import { createPostgresStorage } from '@/lib/db-storage';
import { checkRateLimit } from '@/lib/rate-limit';

const saveHumanLabelSchema = z.object({
  attemptId: z.string().uuid('Invalid attempt ID'),
  label: z.enum(['pass', 'fail']),
  promptId: z.string().uuid('Invalid prompt ID'),
});

export async function saveHumanLabel(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { success } = await checkRateLimit(userId);
  if (!success) {
    throw new Error('Rate limit exceeded. Please wait a minute before saving more labels.');
  }

  try {
    const validated = saveHumanLabelSchema.parse(input);
    const storage = createPostgresStorage(userId);
    const prompt = await storage.getPrompt(validated.promptId);
    if (!prompt) {
      throw new Error('Prompt not found or access denied');
    }

    const saved = await storage.upsertHumanLabel(validated.attemptId, validated.label);
    revalidatePath(`/dashboard/prompts/${validated.promptId}/judge-check`);
    return saved;
  } catch (err) {
    handleActionError(err, 'Failed to save human label');
  }
}
