import type { Metadata } from 'next';
import { getLatestVersion } from '@/db/queries';
import { PromptEditor } from '@/components/domain/prompts/prompt-editor';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { getTestCaseCount, loadPromptPageWithUser, promptPageMetadata } from '@/lib/prompt-page';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return promptPageMetadata(
    id,
    (name) => (name ? `Edit — ${name}` : 'Edit Prompt'),
    'Edit Prompt'
  );
}

export default async function EditPromptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadPromptPageWithUser(id);
  if (!loaded) return null;
  const { prompt, userId } = loaded;

  const [latestVersion, testCaseCount] = await Promise.all([
    getLatestVersion(userId, id),
    getTestCaseCount(id),
  ]);

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={
          latestVersion
            ? `New commit snapshot based on v${latestVersion.versionNumber}`
            : 'Initial commit snapshot'
        }
        latestVersionNumber={latestVersion?.versionNumber ?? null}
        testCount={testCaseCount}
        actionVariant="none"
      />

      <PromptEditor
        promptId={id}
        initialBundle={latestVersion?.bundle ?? null}
      />
    </div>
  );
}
