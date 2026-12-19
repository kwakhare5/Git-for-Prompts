import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { PromptBundle, Version } from '@gfp/core';
import { db } from '@/db';
import { prompts, versions } from '@/db/schema';
import { assertPromptOwned, mapVersion, type Tx } from './shared';

export const RECENT_VERSIONS_LIMIT = 50;

export async function getVersion(ownerId: string, id: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.id, id), eq(prompts.ownerId, ownerId)))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getVersionByNumber(
  ownerId: string,
  promptId: string,
  versionNumber: number
): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(
      and(
        eq(versions.promptId, promptId),
        eq(versions.versionNumber, versionNumber),
        eq(prompts.ownerId, ownerId)
      )
    )
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getLatestVersion(ownerId: string, promptId: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(versions.versionNumber))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function getOldestVersion(ownerId: string, promptId: string): Promise<Version | null> {
  const [row] = await db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(asc(versions.versionNumber))
    .limit(1);

  return row ? mapVersion(row.version) : null;
}

export async function listVersions(
  ownerId: string,
  promptId: string,
  limit?: number
): Promise<Version[]> {
  const baseQuery = db
    .select({ version: versions })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)))
    .orderBy(desc(versions.versionNumber));

  const rows = limit === undefined ? await baseQuery : await baseQuery.limit(limit);
  return rows.map((row) => mapVersion(row.version));
}

export async function countVersions(ownerId: string, promptId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(versions)
    .innerJoin(prompts, eq(versions.promptId, prompts.id))
    .where(and(eq(versions.promptId, promptId), eq(prompts.ownerId, ownerId)));

  return row?.count ?? 0;
}

async function insertNextVersion(
  tx: Tx,
  params: {
    ownerId: string;
    promptId: string;
    bundle: PromptBundle;
    commitMessage?: string | null;
    createdBy?: string;
  }
): Promise<Version> {
  await assertPromptOwned(params.ownerId, params.promptId, tx);
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${params.promptId}))`);

  const [lastVersion] = await tx
    .select({ versionNumber: versions.versionNumber })
    .from(versions)
    .where(eq(versions.promptId, params.promptId))
    .orderBy(desc(versions.versionNumber))
    .limit(1);

  const nextVersionNumber = (lastVersion?.versionNumber ?? 0) + 1;

  const [created] = await tx
    .insert(versions)
    .values({
      promptId: params.promptId,
      versionNumber: nextVersionNumber,
      bundle: params.bundle,
      commitMessage: params.commitMessage ?? null,
      createdBy: params.createdBy ?? params.ownerId,
    })
    .returning();

  await tx
    .update(prompts)
    .set({ currentVersionId: created.id, updatedAt: new Date() })
    .where(eq(prompts.id, params.promptId));

  return mapVersion(created);
}

export async function createVersionRecord(
  ownerId: string,
  params: {
    promptId: string;
    bundle: PromptBundle;
    commitMessage?: string | null;
  }
): Promise<Version> {
  return db.transaction((tx) =>
    insertNextVersion(tx, {
      ownerId,
      promptId: params.promptId,
      bundle: params.bundle,
      commitMessage: params.commitMessage,
      createdBy: ownerId,
    })
  );
}

export async function restoreVersionRecord(
  ownerId: string,
  params: { promptId: string; versionId: string }
): Promise<Version> {
  return db.transaction(async (tx) => {
    await assertPromptOwned(ownerId, params.promptId, tx);

    const [versionToRestore] = await tx
      .select()
      .from(versions)
      .where(eq(versions.id, params.versionId))
      .limit(1);

    if (!versionToRestore) {
      throw new Error('Version not found');
    }

    if (versionToRestore.promptId !== params.promptId) {
      throw new Error('Version does not belong to this prompt');
    }

    return insertNextVersion(tx, {
      ownerId,
      promptId: params.promptId,
      bundle: versionToRestore.bundle,
      commitMessage: `Restored from v${versionToRestore.versionNumber}`,
      createdBy: ownerId,
    });
  });
}
