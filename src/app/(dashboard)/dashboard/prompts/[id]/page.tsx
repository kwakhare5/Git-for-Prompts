import Link from 'next/link';
import { PromptDetailClient } from '@/components/domain/prompts/prompt-detail-client';
import { DeletePromptButton } from '@/components/domain/prompts/delete-prompt-button';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import {
  loadPromptPage,
  getRecentVersions,
  getVersionCount,
  getTestCaseCount,
  promptPageMetadata,
} from '@/lib/prompt-page';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(id, (name) => name ?? 'Prompt', 'Prompt');
}

export default async function PromptDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prompt = await loadPromptPage(id);
  if (!prompt) return null;

  const [allVersions, totalVersionCount, testCaseCount] = await Promise.all([
    getRecentVersions(id),
    getVersionCount(id),
    getTestCaseCount(id),
  ]);

  const activeVersion = allVersions[0];
  const hasVersions = allVersions.length > 0;

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={prompt.description}
        latestVersionNumber={activeVersion?.versionNumber ?? null}
        testCount={testCaseCount}
        actionVariant="primary"
      />

      {hasVersions ? (
        <PromptDetailClient
          promptId={id}
          versions={allVersions}
          totalVersionCount={totalVersionCount}
          initialActiveVersionId={activeVersion?.id}
        />
      ) : (
        <div className="p-6 sm:p-8 text-center border border-white/10 rounded-xl bg-bg-card space-y-4">
          <p className="type-small text-zinc-400">No versions saved yet for this prompt.</p>
          <Link
            href={`/dashboard/prompts/${id}/edit`}
            className="btn-primary btn-interactive"
          >
            Save first version
          </Link>
          <div className="max-w-xs mx-auto">
            <DeletePromptButton promptId={id} />
          </div>
        </div>
      )}
    </div>
  );
}
