import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import type { Prompt, Version } from '@gfp/core';
import {
  countTestCases,
  countVersions,
  getPrompt,
  listVersions,
  RECENT_VERSIONS_LIMIT,
} from '@/db/queries';
import { getAuthUserId } from '@/lib/auth';

type PromptRecord = Prompt;
export type VersionRecord = Version;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export async function loadPromptPageWithUser(
  id: string
): Promise<{ prompt: PromptRecord; userId: string } | null> {
  const userId = await getAuthUserId();
  if (!userId) return null;
  if (!isValidUuid(id)) notFound();

  const prompt = await getPrompt(userId, id);
  if (!prompt) notFound();

  return { prompt, userId };
}

export async function loadPromptPage(id: string): Promise<PromptRecord | null> {
  const result = await loadPromptPageWithUser(id);
  return result?.prompt ?? null;
}

export async function getRecentVersions(promptId: string): Promise<VersionRecord[]> {
  const userId = await getAuthUserId();
  if (!userId || !isValidUuid(promptId)) return [];
  return listVersions(userId, promptId, RECENT_VERSIONS_LIMIT);
}

export async function getVersionCount(promptId: string): Promise<number> {
  const userId = await getAuthUserId();
  if (!userId || !isValidUuid(promptId)) return 0;
  return countVersions(userId, promptId);
}

export async function getTestCaseCount(promptId: string): Promise<number> {
  const userId = await getAuthUserId();
  if (!userId || !isValidUuid(promptId)) return 0;
  return countTestCases(userId, promptId);
}

export async function promptPageMetadata(
  id: string,
  buildTitle: (promptName: string | null) => string,
  unauthenticatedTitle: string
): Promise<Metadata> {
  const userId = await getAuthUserId();
  if (!userId) return { title: unauthenticatedTitle };
  if (!isValidUuid(id)) return { title: buildTitle(null) };

  const prompt = await getPrompt(userId, id);
  return { title: buildTitle(prompt?.name ?? null) };
}
