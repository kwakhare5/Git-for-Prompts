/**
 * POST /api/cron/regression-tests
 *
 * Runs scheduled test suites for all prompts that have testSchedule set and
 * are due for a run. Fires webhook alerts if any tests fail.
 *
 * Authorization: Bearer ${CRON_SECRET}
 * Triggered by: vercel.json cron ("0 2 * * *" = 2am UTC daily)
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { prompts, versions, testCases } from '@/db/schema';
import { eq, and, isNotNull, lt, or, isNull } from 'drizzle-orm';
import { runEvaluations, persistResults } from '@/lib/test-runner';
import { fireWebhooks } from '@/lib/webhooks';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5-minute Vercel function timeout

export async function GET(req: NextRequest) {
  return POST(req);
}

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('Authorization');
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const duePrompts = await db
    .select()
    .from(prompts)
    .where(
      and(
        isNotNull(prompts.testSchedule),
        isNotNull(prompts.currentVersionId),
        or(
          and(
            eq(prompts.testSchedule, 'daily'),
            or(isNull(prompts.lastScheduledTestAt), lt(prompts.lastScheduledTestAt, oneDayAgo))
          ),
          and(
            eq(prompts.testSchedule, 'weekly'),
            or(isNull(prompts.lastScheduledTestAt), lt(prompts.lastScheduledTestAt, oneWeekAgo))
          )
        )
      )
    );

  if (duePrompts.length === 0) {
    return NextResponse.json({ success: true, ran: 0, message: 'No prompts due for testing' });
  }

  const results: { promptId: string; passed: number; failed: number }[] = [];

  for (const prompt of duePrompts) {
    if (!prompt.currentVersionId) continue;

    try {
      const [currentVersion] = await db
        .select()
        .from(versions)
        .where(eq(versions.id, prompt.currentVersionId));

      if (!currentVersion) continue;

      const cases = await db
        .select()
        .from(testCases)
        .where(eq(testCases.promptId, prompt.id));

      if (cases.length === 0) {
        await db
          .update(prompts)
          .set({ lastScheduledTestAt: now })
          .where(eq(prompts.id, prompt.id));
        continue;
      }

      // V2 bundles: the bundle's systemPrompt becomes the top-level system
      // message, with the version content used as the user template.
      const systemPrompt = currentVersion.bundle?.systemPrompt ?? null;

      const attempts = await runEvaluations(
        currentVersion.content,
        cases,
        '[regression-cron]',
        systemPrompt
      );

      const rowsToInsert = attempts
        .filter((a): a is Extract<typeof a, { ok: true }> => a.ok)
        .map((a) => ({
          versionId: currentVersion.id,
          testCaseId: a.testCaseId,
          passed: a.result.passed,
          actualOutput: a.result.actualOutput,
        }));

      const { persistError } = await persistResults(rowsToInsert, '[regression-cron]');
      if (persistError) continue;

      const failedCount = attempts.filter((a) => !a.ok || !a.result.passed).length;
      const passedCount = attempts.length - failedCount;

      results.push({ promptId: prompt.id, passed: passedCount, failed: failedCount });

      await db
        .update(prompts)
        .set({ lastScheduledTestAt: now })
        .where(eq(prompts.id, prompt.id));

      if (failedCount > 0) {
        void fireWebhooks(prompt.ownerId, {
          event: 'version.created', // reuse event shape — callers can filter by event name
          promptId: prompt.id,
          promptName: prompt.name,
          versionId: currentVersion.id,
          versionNumber: currentVersion.versionNumber,
          commitMessage: `Scheduled test alert: ${failedCount}/${attempts.length} failed`,
          variables: currentVersion.variables,
          createdAt: now,
        });
      }
    } catch (err) {
      console.error(`[regression-cron] Failed for prompt ${prompt.id}:`, err);
    }
  }

  return NextResponse.json({
    success: true,
    ran: duePrompts.length,
    results,
    timestamp: now.toISOString(),
  });
}
