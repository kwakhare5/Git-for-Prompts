import { getAuthUserId } from "@/lib/auth";
import { db } from "@/db";
import { prompts, versions, testResults, apiKeys } from "@/db/schema";
import { eq, desc, count, inArray } from "drizzle-orm";
import Link from "next/link";
import { DashboardOverview } from "@/components/domain/dashboard/dashboard-overview";
import { CreateSamplePromptButton } from "@/components/domain/prompts/create-sample-prompt-button";

export const dynamic = 'force-dynamic';
export const metadata = { title: "Dashboard · Git for Prompts" };

async function getPromptsWithStats(userId: string) {
  const userPrompts = await db
    .select()
    .from(prompts)
    .where(eq(prompts.ownerId, userId))
    .orderBy(desc(prompts.updatedAt));

  if (userPrompts.length === 0) return { promptsWithStats: [], totalKeys: 0, totalVersionCount: 0 };

  const promptIds = userPrompts.map((p) => p.id);

  const [versionCounts, userApiKeys] = await Promise.all([
    db
      .select({ promptId: versions.promptId, count: count() })
      .from(versions)
      .where(inArray(versions.promptId, promptIds))
      .groupBy(versions.promptId),
    db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(eq(apiKeys.ownerId, userId)),
  ]);

  const versionCountMap = new Map(versionCounts.map((r) => [r.promptId, r.count]));
  const totalVersionCount = versionCounts.reduce((acc, r) => acc + r.count, 0);

  const latestVersionIds = userPrompts
    .map((p) => p.currentVersionId)
    .filter((id): id is string => id != null);

  const versionToPromptMap = new Map(
    userPrompts
      .filter((p): p is typeof p & { currentVersionId: string } => p.currentVersionId != null)
      .map((p) => [p.currentVersionId, p.id])
  );

  const latestTestResults =
    latestVersionIds.length > 0
      ? await db
          .select({
            versionId: testResults.versionId,
            testCaseId: testResults.testCaseId,
            passed: testResults.passed,
            runAt: testResults.runAt,
          })
          .from(testResults)
          .where(inArray(testResults.versionId, latestVersionIds))
      : [];

  const latestByKey = new Map<string, { passed: boolean; runAt: Date }>();
  for (const r of latestTestResults) {
    const key = `${r.versionId}:${r.testCaseId}`;
    const existing = latestByKey.get(key);
    if (!existing || r.runAt > existing.runAt) {
      latestByKey.set(key, { passed: r.passed, runAt: r.runAt });
    }
  }

  const testStatMap = new Map<string, { passed: number; total: number }>();
  for (const [key, result] of latestByKey) {
    const versionId = key.split(':')[0];
    const promptId = versionToPromptMap.get(versionId);
    if (!promptId) continue;
    const entry = testStatMap.get(promptId) ?? { passed: 0, total: 0 };
    entry.total += 1;
    if (result.passed) entry.passed += 1;
    testStatMap.set(promptId, entry);
  }

  const promptsWithStats = userPrompts.map((prompt) => {
    const tests = testStatMap.get(prompt.id) ?? { passed: 0, total: 0 };
    return {
      ...prompt,
      versionCount: versionCountMap.get(prompt.id) ?? 0,
      testsPassed: tests.passed,
      testsTotal: tests.total,
    };
  });

  return { promptsWithStats, totalKeys: userApiKeys.length, totalVersionCount };
}

export default async function DashboardPage() {
  const userId = await getAuthUserId();
  if (!userId) return null;

  const { promptsWithStats, totalKeys, totalVersionCount } = await getPromptsWithStats(userId);

  const testedPrompts = promptsWithStats.filter((p) => p.testsTotal > 0);
  const totalPassed = testedPrompts.reduce((acc, p) => acc + p.testsPassed, 0);
  const totalTests = testedPrompts.reduce((acc, p) => acc + p.testsTotal, 0);
  const avgPassRate = totalTests > 0 ? `${Math.round((totalPassed / totalTests) * 100)}%` : '100%';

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
        <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-zinc-800/80">
            <div className="space-y-1">
              <h2 className="type-h3 text-zinc-100">No prompts yet</h2>
              <p className="type-small text-zinc-400 max-w-md">
                Create a prompt in the studio or initialize one locally in your terminal.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <CreateSamplePromptButton />
              <Link href="/dashboard/new" className="btn-primary">
                Create prompt
              </Link>
            </div>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-bg-page p-5 space-y-3">
            <div className="type-label text-zinc-500">CLI quickstart</div>
            <div className="space-y-2 type-small text-zinc-300 font-mono">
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
