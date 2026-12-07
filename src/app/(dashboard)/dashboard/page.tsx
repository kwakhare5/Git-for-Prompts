import { getAuthUserId } from "@/lib/auth";
import { db } from "@/db";
import { prompts, versions, apiKeys, attempts } from "@/db/schema";
import { eq, desc, inArray } from "drizzle-orm";
import Link from "next/link";
import { DashboardOverview } from "@/components/domain/dashboard/dashboard-overview";

export const dynamic = 'force-dynamic';
export const metadata = { title: "Dashboard" };

async function getPromptsWithStats(userId: string) {
  const userPrompts = await db
    .select()
    .from(prompts)
    .where(eq(prompts.ownerId, userId))
    .orderBy(desc(prompts.updatedAt));

  if (userPrompts.length === 0) return { promptsWithStats: [], totalKeys: 0, totalVersionCount: 0 };

  const promptIds = userPrompts.map((p) => p.id);

  const [promptVersions, userApiKeys] = await Promise.all([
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
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(eq(apiKeys.ownerId, userId)),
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
  const targetVersionIds: string[] = [];

  for (const prompt of userPrompts) {
    const candidate =
      prompt.currentVersionId && validVersionIds.has(prompt.currentVersionId)
        ? prompt.currentVersionId
        : latestVersionByPrompt.get(prompt.id);

    if (candidate) {
      targetVersionByPrompt.set(prompt.id, candidate);
      targetVersionIds.push(candidate);
    }
  }

  const uniqueTargetVersionIds = [...new Set(targetVersionIds)];
  const statsByVersion = new Map<string, { passed: number; total: number }>();

  if (uniqueTargetVersionIds.length > 0) {
    const versionAttempts = await db
      .select({
        versionId: attempts.versionId,
        status: attempts.status,
      })
      .from(attempts)
      .where(inArray(attempts.versionId, uniqueTargetVersionIds));

    for (const attempt of versionAttempts) {
      if (attempt.status === 'error') continue;
      const current = statsByVersion.get(attempt.versionId) ?? { passed: 0, total: 0 };
      current.total += 1;
      if (attempt.status === 'pass') {
        current.passed += 1;
      }
      statsByVersion.set(attempt.versionId, current);
    }
  }

  const promptsWithStats = userPrompts.map((prompt) => {
    const targetVersionId = targetVersionByPrompt.get(prompt.id);
    const attemptStats = targetVersionId ? statsByVersion.get(targetVersionId) : undefined;
    return {
      ...prompt,
      versionCount: versionCountMap.get(prompt.id) ?? 0,
      testsPassed: attemptStats?.passed ?? 0,
      testsTotal: attemptStats?.total ?? 0,
    };
  });

  return {
    promptsWithStats,
    totalKeys: userApiKeys.length,
    totalVersionCount: promptVersions.length,
  };
}

export default async function DashboardPage() {
  const userId = await getAuthUserId();
  if (!userId) return null;

  const { promptsWithStats, totalKeys, totalVersionCount } = await getPromptsWithStats(userId);

  const testedPrompts = promptsWithStats.filter((p) => p.testsTotal > 0);
  const totalPassed = testedPrompts.reduce((acc, p) => acc + p.testsPassed, 0);
  const totalTests = testedPrompts.reduce((acc, p) => acc + p.testsTotal, 0);
  const avgPassRate = totalTests > 0 ? `${Math.round((totalPassed / totalTests) * 100)}%` : '—';

  return (
    <DashboardOverview
      prompts={promptsWithStats}
      stats={{
        totalPrompts: promptsWithStats.length,
        totalVersions: totalVersionCount,
        avgPassRate,
        totalKeys,
      }}
      emptyState={
        <div className="panel p-6 sm:p-8 space-y-6">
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

          <div className="border-t border-zinc-800/80 pt-5 space-y-3">
            <div className="type-label text-zinc-500">CLI quickstart</div>
            <div className="space-y-2 type-small font-mono">
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">npx gitforprompts init my-prompt-repo</span>
              </div>
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">npx gitforprompts add system &quot;You are a code assistant&quot;</span>
              </div>
              <div>
                <span className="text-zinc-500 select-none">$ </span>
                <span className="text-zinc-100">npx gitforprompts run system</span>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}
