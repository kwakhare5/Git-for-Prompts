import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { and, count, desc, eq, type InferSelectModel } from 'drizzle-orm';
import { getAuthUserId } from '@/lib/auth';
import { db } from '@/db';
import { prompts, testCases, versions } from '@/db/schema';
import { RECENT_VERSIONS_LIMIT } from '@/lib/constants';

export type PromptRecord = InferSelectModel<typeof prompts>;
export type VersionRecord = InferSelectModel<typeof versions>;

export async function loadPromptPageWithUser(
  id: string
): Promise<{ prompt: PromptRecord; userId: string } | null> {
  const userId = await getAuthUserId();
  if (!userId) return null;

  const [prompt] = await db
    .select()
    .from(prompts)
    .where(and(eq(prompts.id, id), eq(prompts.ownerId, userId)));

  if (!prompt) notFound();

  return { prompt, userId };
}

export async function loadPromptPage(id: string): Promise<PromptRecord | null> {
  const result = await loadPromptPageWithUser(id);
  return result?.prompt ?? null;
}

export async function getRecentVersions(promptId: string): Promise<VersionRecord[]> {
  return db
    .select()
    .from(versions)
    .where(eq(versions.promptId, promptId))
    .orderBy(desc(versions.versionNumber))
    .limit(RECENT_VERSIONS_LIMIT);
}

export async function getVersionCount(promptId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(versions)
    .where(eq(versions.promptId, promptId));
  return row?.count ?? 0;
}

export async function getTestCaseCount(promptId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(testCases)
    .where(eq(testCases.promptId, promptId));
  return row?.count ?? 0;
}

export async function promptPageMetadata(
  id: string,
  buildTitle: (promptName: string | null) => string,
  unauthenticatedTitle: string
): Promise<Metadata> {
  const userId = await getAuthUserId();
  if (!userId) return { title: unauthenticatedTitle };

  const [prompt] = await db
    .select({ name: prompts.name })
    .from(prompts)
    .where(and(eq(prompts.id, id), eq(prompts.ownerId, userId)));

  return { title: buildTitle(prompt?.name ?? null) };
}
