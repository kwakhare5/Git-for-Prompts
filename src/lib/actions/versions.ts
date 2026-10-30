'use server';

import { getAuthUserId } from '@/lib/auth';
import { db } from '@/db';
import { versions, prompts } from '@/db/schema';
import { createVersionSchema, restoreVersionSchema } from '@/lib/validations';
import { revalidatePath } from 'next/cache';
import { eq, desc, and, sql } from 'drizzle-orm';
import { handleActionError } from '@/lib/action-error';
import { extractVariables, extractBundleVariables, extractContentFromBundle, type PromptBundle } from '@gfp/core';
import { checkRateLimit } from '@/lib/rate-limit';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Keyed by promptId hash (not row locks) so concurrent version 1 and N+1 inserts serialize safely.
export async function insertNextVersion(
  tx: Tx,
  params: {
    promptId: string;
    content: string;
    commitMessage?: string;
    createdBy: string;
    bundle?: PromptBundle; // optional full bundle payload
  }
) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${params.promptId}))`);

  const [lastVersion] = await tx
    .select({ versionNumber: versions.versionNumber })
    .from(versions)
    .where(eq(versions.promptId, params.promptId))
    .orderBy(desc(versions.versionNumber))
    .limit(1);

  const nextVersionNumber = (lastVersion?.versionNumber ?? 0) + 1;

  const resolvedContent = params.bundle
    ? extractContentFromBundle(params.bundle)
    : params.content;

  const resolvedVariables = params.bundle
    ? extractBundleVariables(params.bundle)
    : extractVariables(params.content);

  const [created] = await tx
    .insert(versions)
    .values({
      promptId: params.promptId,
      versionNumber: nextVersionNumber,
      content: resolvedContent,
      bundle: params.bundle ?? null,
      commitMessage: params.commitMessage,
      createdBy: params.createdBy,
      variables: resolvedVariables,
    })
    .returning();

  await tx
    .update(prompts)
    .set({ currentVersionId: created.id, updatedAt: new Date() })
    .where(eq(prompts.id, params.promptId))
    .returning();

  return created;
}

export async function createVersion(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { success } = await checkRateLimit(`expensive:${userId}`);
  if (!success) throw new Error('Rate limit exceeded. Please wait a minute before creating more versions.');

  try {
    const validated = createVersionSchema.parse(input);

    // Verify prompt ownership before any writes
    const [prompt] = await db
      .select()
      .from(prompts)
      .where(and(eq(prompts.id, validated.promptId), eq(prompts.ownerId, userId)));

    if (!prompt) throw new Error('Prompt not found or access denied');

    const newVersion = await db.transaction((tx) =>
      insertNextVersion(tx, {
        promptId: validated.promptId,
        content: validated.content ?? '', // derived from bundle if not provided
        bundle: validated.bundle,
        commitMessage: validated.commitMessage,
        createdBy: userId,
      })
    );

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

  const { success } = await checkRateLimit(`expensive:${userId}`);
  if (!success) throw new Error('Rate limit exceeded. Please wait a minute before restoring versions.');

  try {
    const validated = restoreVersionSchema.parse(input);

    const [versionToRestore] = await db
      .select()
      .from(versions)
      .where(eq(versions.id, validated.versionId));

    if (!versionToRestore) throw new Error('Version not found');

    const [prompt] = await db
      .select()
      .from(prompts)
      .where(and(eq(prompts.id, validated.promptId), eq(prompts.ownerId, userId)));

    if (!prompt) throw new Error('Prompt not found or access denied');

    // Security: ensure the version actually belongs to the requested prompt.
    // Without this, a user could pass their own promptId + a foreign versionId
    // to read another user's prompt content into their own version history.
    if (versionToRestore.promptId !== validated.promptId) {
      throw new Error('Version does not belong to this prompt');
    }

    const restoredVersion = await db.transaction((tx) =>
      insertNextVersion(tx, {
        promptId: validated.promptId,
        content: versionToRestore.content,
        bundle: versionToRestore.bundle ?? undefined,
        commitMessage: `Restored from v${versionToRestore.versionNumber}`,
        createdBy: userId,
      })
    );

    revalidatePath('/dashboard');
    revalidatePath(`/dashboard/prompts/${validated.promptId}`);
    return restoredVersion;
  } catch (err) {
    handleActionError(err, 'Failed to restore version');
  }
}

