'use server';

import { getAuthUserId } from '@/lib/auth';
import { db } from '@/db';
import { prompts, webhooks } from '@/db/schema';
import { revalidatePath } from 'next/cache';
import { eq, and } from 'drizzle-orm';
import { randomBytes, createHash } from 'crypto';
import { validateWebhookUrl } from '@/lib/security/ssrf';
import { createWebhookSchema, deleteWebhookSchema } from '@/lib/validations';

export async function createWebhook(input: unknown): Promise<{ id: string; secret: string }> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const validated = createWebhookSchema.parse(input);

  // Pre-flight SSRF validation to prevent registering unroutable, loopback, or private IPs
  const ssrfCheck = await validateWebhookUrl(validated.url);
  if (!ssrfCheck.valid) {
    throw new Error(`Invalid webhook URL: ${ssrfCheck.reason}`);
  }

  if (validated.promptId) {
    const [ownedPrompt] = await db
      .select({ id: prompts.id })
      .from(prompts)
      .where(and(eq(prompts.id, validated.promptId), eq(prompts.ownerId, userId)));

    if (!ownedPrompt) throw new Error('Prompt not found or access denied');
  }

  // Generate a random 32-byte secret — shown once, never stored.
  // Store only SHA-256(secret) for HMAC signing at delivery time.
  const secret = `gfp_whsec_${randomBytes(24).toString('hex')}`;
  const secretHash = createHash('sha256').update(secret).digest('hex');

  const [webhook] = await db
    .insert(webhooks)
    .values({
      ownerId: userId,
      promptId: validated.promptId ?? null,
      url: validated.url,
      secretHash,
      label: validated.label,
    })
    .returning({ id: webhooks.id });

  revalidatePath('/dashboard/webhooks');
  return { id: webhook.id, secret };
}

export async function deleteWebhook(input: unknown) {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { webhookId } = deleteWebhookSchema.parse(input);

  const [deleted] = await db
    .delete(webhooks)
    .where(and(eq(webhooks.id, webhookId), eq(webhooks.ownerId, userId)))
    .returning({ id: webhooks.id });

  if (!deleted) throw new Error('Webhook not found or access denied');

  revalidatePath('/dashboard/webhooks');
  return { success: true };
}

export async function listWebhooks() {
  const userId = await getAuthUserId();
  if (!userId) return [];

  return db
    .select({
      id: webhooks.id,
      url: webhooks.url,
      promptId: webhooks.promptId,
      label: webhooks.label,
      createdAt: webhooks.createdAt,
    })
    .from(webhooks)
    .where(eq(webhooks.ownerId, userId));
}

