import type { Attempt } from '@gfp/core';
import { getAuthUserId } from '@/lib/auth';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
import { createPostgresStorage } from '@/lib/db-storage';
import { loadPromptPage, promptPageMetadata } from '@/lib/prompt-page';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { TestsStudio } from '@/components/domain/evals/tests-studio';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(id, (name) => (name ? `Tests — ${name}` : 'Tests'), 'Tests');
}

export default async function PromptTestsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prompt = await loadPromptPage(id);
  const userId = await getAuthUserId();
  if (!prompt || !userId) return null;

  const storage = createPostgresStorage(userId);
  const [versions, testCases, heldOutRuns] = await Promise.all([
    storage.listVersions(id),
    storage.listTestCases(id),
    storage.listHeldOutRuns(id),
  ]);

  const attemptLists = await Promise.all(versions.map((v) => storage.listAttempts(v.id)));
  const initialAttemptsByVersion: Record<string, Attempt[]> = {};
  versions.forEach((v, idx) => {
    initialAttemptsByVersion[v.id] = attemptLists[idx] ?? [];
  });

  const initialVersionId =
    (prompt.currentVersionId && versions.some((v) => v.id === prompt.currentVersionId)
      ? prompt.currentVersionId
      : versions[0]?.id) ?? '';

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

      <TestsStudio
        promptId={id}
        versions={versions}
        initialTestCases={testCases}
        initialAttemptsByVersion={initialAttemptsByVersion}
        initialHeldOutRunCount={heldOutRuns.length}
        initialVersionId={initialVersionId}
        defaultProviders={defaultProviders}
      />
    </div>
  );
}
