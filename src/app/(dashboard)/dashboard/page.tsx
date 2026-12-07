import { getAuthUserId } from '@/lib/auth';
import { db } from '@/db';
import {
  prompts,
  versions,
  attempts,
  judgeChecks,
  compareReports,
  heldOutRuns,
} from '@/db/schema';
import { eq, desc, inArray } from 'drizzle-orm';
import Link from 'next/link';
import type { CompareVerdict } from '@gfp/core';
import {
  DashboardOverview,
  type DashboardStats,
} from '@/components/domain/dashboard/dashboard-overview';
import type { PromptWithStats } from '@/components/domain/dashboard/prompt-repositories-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

async function getDashboardData(userId: string): Promise<{
  promptsWithStats: PromptWithStats[];
  stats: DashboardStats;
}> {
  const userPrompts = await db
    .select()
    .from(prompts)
    .where(eq(prompts.ownerId, userId))
    .orderBy(desc(prompts.updatedAt));

  if (userPrompts.length === 0) {
    return {
      promptsWithStats: [],
      stats: {
        nonErrorPassRate: '—',
        nonErrorPassed: 0,
        nonErrorTotal: 0,
        latestJudgeKappa: null,
        heldOutRunCount: 0,
        totalAttempts: 0,
        totalTokens: null,
      },
    };
  }

  const promptIds = userPrompts.map((p) => p.id);

  const [promptVersions, userJudgeChecks, userCompareReports, userHeldOutRuns] = await Promise.all([
    db
      .select({
        id: versions.id,
        promptId: versions.promptId,
        versionNumber: versions.versionNumber,
      })
      .from(versions)
      .where(inArray(versions.promptId, promptIds))
      .orderBy(desc(versions.versionNumber)),
    db
      .select({
        promptId: judgeChecks.promptId,
        cohensKappa: judgeChecks.cohensKappa,
        createdAt: judgeChecks.createdAt,
      })
      .from(judgeChecks)
      .where(inArray(judgeChecks.promptId, promptIds))
      .orderBy(desc(judgeChecks.createdAt)),
    db
      .select({
        promptId: compareReports.promptId,
        verdict: compareReports.verdict,
        createdAt: compareReports.createdAt,
      })
      .from(compareReports)
      .where(inArray(compareReports.promptId, promptIds))
      .orderBy(desc(compareReports.createdAt)),
    db
      .select({ id: heldOutRuns.id })
      .from(heldOutRuns)
      .where(inArray(heldOutRuns.promptId, promptIds)),
  ]);

  const versionCountMap = new Map<string, number>();
  const latestVersionByPrompt = new Map<string, string>();
  const validVersionIds = new Set<string>();

  for (const v of promptVersions) {
    validVersionIds.add(v.id);
    versionCountMap.set(v.promptId, (versionCountMap.get(v.promptId) ?? 0) + 1);
    if (!latestVersionByPrompt.has(v.promptId)) {
      latestVersionByPrompt.set(v.promptId, v.id);
    }
  }

  const targetVersionByPrompt = new Map<string, string>();
  const targetVersionIdSet = new Set<string>();

  for (const prompt of userPrompts) {
    const candidate =
      prompt.currentVersionId && validVersionIds.has(prompt.currentVersionId)
        ? prompt.currentVersionId
        : latestVersionByPrompt.get(prompt.id);

    if (candidate) {
      targetVersionByPrompt.set(prompt.id, candidate);
      targetVersionIdSet.add(candidate);
    }
  }

  const latestVerdictByPrompt = new Map<string, CompareVerdict>();
  for (const report of userCompareReports) {
    if (!latestVerdictByPrompt.has(report.promptId)) {
      latestVerdictByPrompt.set(report.promptId, report.verdict);
    }
  }

  const statsByTargetVersion = new Map<
    string,
    { passed: number; failed: number; error: number; total: number }
  >();

  let totalAttempts = 0;
  let summedTokens = 0;
  let hasKnownTokens = false;

  const allVersionIds = [...validVersionIds];
  if (allVersionIds.length > 0) {
    const allAttempts = await db
      .select({
        versionId: attempts.versionId,
        status: attempts.status,
        execTokensIn: attempts.execTokensIn,
        execTokensOut: attempts.execTokensOut,
        judgeTokensIn: attempts.judgeTokensIn,
        judgeTokensOut: attempts.judgeTokensOut,
      })
      .from(attempts)
      .where(inArray(attempts.versionId, allVersionIds));

    totalAttempts = allAttempts.length;

    for (const attempt of allAttempts) {
      const tokenParts = [
        attempt.execTokensIn,
        attempt.execTokensOut,
        attempt.judgeTokensIn,
        attempt.judgeTokensOut,
      ];
      for (const part of tokenParts) {
        if (typeof part === 'number' && Number.isFinite(part)) {
          summedTokens += part;
          hasKnownTokens = true;
        }
      }

      if (!targetVersionIdSet.has(attempt.versionId)) continue;

      const current = statsByTargetVersion.get(attempt.versionId) ?? {
        passed: 0,
        failed: 0,
        error: 0,
        total: 0,
      };
      current.total += 1;
      if (attempt.status === 'pass') {
        current.passed += 1;
      } else if (attempt.status === 'fail') {
        current.failed += 1;
      } else {
        current.error += 1;
      }
      statsByTargetVersion.set(attempt.versionId, current);
    }
  }

  const promptsWithStats: PromptWithStats[] = userPrompts.map((prompt) => {
    const targetVersionId = targetVersionByPrompt.get(prompt.id);
    const attemptStats = targetVersionId ? statsByTargetVersion.get(targetVersionId) : undefined;
    return {
      ...prompt,
      versionCount: versionCountMap.get(prompt.id) ?? 0,
      testsPassed: attemptStats?.passed ?? 0,
      testsFailed: attemptStats?.failed ?? 0,
      testsError: attemptStats?.error ?? 0,
      testsTotal: attemptStats?.total ?? 0,
      latestVerdict: latestVerdictByPrompt.get(prompt.id) ?? null,
    };
  });

  const nonErrorPassed = promptsWithStats.reduce((acc, p) => acc + p.testsPassed, 0);
  const nonErrorTotal = promptsWithStats.reduce(
    (acc, p) => acc + p.testsPassed + (p.testsFailed ?? 0),
    0
  );
  const nonErrorPassRate =
    nonErrorTotal > 0 ? `${Math.round((nonErrorPassed / nonErrorTotal) * 100)}%` : '—';

  const latestJudgeKappa = userJudgeChecks[0]?.cohensKappa ?? null;

  return {
    promptsWithStats,
    stats: {
      nonErrorPassRate,
      nonErrorPassed,
      nonErrorTotal,
      latestJudgeKappa,
      heldOutRunCount: userHeldOutRuns.length,
      totalAttempts,
      totalTokens: hasKnownTokens ? summedTokens : null,
    },
  };
}

export default async function DashboardPage() {
  const userId = await getAuthUserId();
  if (!userId) return null;

  const { promptsWithStats, stats } = await getDashboardData(userId);

  return (
    <DashboardOverview
      prompts={promptsWithStats}
      stats={stats}
      emptyState={
        <div className="panel p-6 sm:p-8 space-y-6 border-white/10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="type-h3 text-zinc-100">No prompts yet</h2>
              <p className="type-small text-zinc-400 max-w-md">
                Create a prompt in the studio or initialize one locally in your terminal.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <Link href="/dashboard/new" className="btn-primary">
                Create prompt
              </Link>
            </div>
          </div>

          <div className="border-t border-white/10 pt-5 space-y-3">
            <div className="type-label text-zinc-400">CLI quickstart</div>
            <div className="space-y-2 text-xs font-mono bg-bg-panel border border-white/10 rounded-lg p-4">
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">npx gitforprompts init</span>
              </div>
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">
                  npx gitforprompts add system &quot;You are a concise assistant&quot;
                </span>
              </div>
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">
                  npx gitforprompts test-import system cases.json
                </span>
              </div>
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">npx gitforprompts run system -n 5</span>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}
