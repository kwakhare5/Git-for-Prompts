import type { Attempt } from '@gfp/core';
import {
  listAttempts,
  listHeldOutRuns,
  listTestCases,
  listVersions,
} from '@/db/queries';
import { loadPromptPageWithUser, promptPageMetadata } from '@/lib/prompt-page';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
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
  const loaded = await loadPromptPageWithUser(id);
  if (!loaded) return null;
  const { prompt, userId } = loaded;

  const [versions, testCases, heldOutRuns] = await Promise.all([
    listVersions(userId, id),
    listTestCases(userId, id),
    listHeldOutRuns(userId, id),
  ]);

  const attemptLists = await Promise.all(versions.map((v) => listAttempts(userId, v.id)));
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
