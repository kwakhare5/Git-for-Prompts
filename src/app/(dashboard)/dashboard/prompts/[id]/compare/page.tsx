import { getAuthUserId } from '@/lib/auth';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
import { createPostgresStorage } from '@/lib/db-storage';
import { loadPromptPage, promptPageMetadata } from '@/lib/prompt-page';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { CompareStudio } from '@/components/domain/evals/compare-studio';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(id, (name) => (name ? `Compare — ${name}` : 'Compare'), 'Compare');
}

export default async function PromptComparePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prompt = await loadPromptPage(id);
  const userId = await getAuthUserId();
  if (!prompt || !userId) return null;

  const storage = createPostgresStorage(userId);
  const [versions, testCases, reports, latestJudgeCheck, heldOutRuns] = await Promise.all([
    storage.listVersions(id),
    storage.listTestCases(id),
    storage.listCompareReports(id),
    storage.getLatestJudgeCheck(id),
    storage.listHeldOutRuns(id),
  ]);

  const defaultProviders = resolveEvalProviderConfig();

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={prompt.description}
        latestVersionNumber={versions[0]?.versionNumber ?? null}
        testCount={testCases.length}
      />

      <CompareStudio
        promptId={id}
        versions={versions}
        testCases={testCases}
        initialReports={reports}
        latestJudgeCheck={latestJudgeCheck}
        initialHeldOutRunCount={heldOutRuns.length}
        defaultProviders={defaultProviders}
      />
    </div>
  );
}
