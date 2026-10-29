import { getAuthUserId } from '@/lib/auth';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
import { createPostgresStorage } from '@/lib/db-storage';
import { loadPromptPage, promptPageMetadata } from '@/lib/prompt-page';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { BisectStudio } from '@/components/domain/evals/bisect-studio';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(id, (name) => (name ? `Bisect — ${name}` : 'Bisect'), 'Bisect');
}

export default async function PromptBisectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prompt = await loadPromptPage(id);
  const userId = await getAuthUserId();
  if (!prompt || !userId) return null;

  const storage = createPostgresStorage(userId);
  const [versions, allTestCases] = await Promise.all([
    storage.listVersions(id),
    storage.listTestCases(id),
  ]);

  const devCaseCount = allTestCases.filter((tc) => tc.split === 'dev').length;
  const defaultProviders = resolveEvalProviderConfig();

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={prompt.description}
        latestVersionNumber={versions[0]?.versionNumber ?? null}
        testCount={allTestCases.length}
      />

      <BisectStudio
        promptId={id}
        versions={versions}
        devCaseCount={devCaseCount}
        defaultProviders={defaultProviders}
      />
    </div>
  );
}
