import Link from 'next/link';
import { PromptDetailClient } from '@/components/domain/prompts/prompt-detail-client';
import { PromptSubnav } from '@/components/domain/prompts/prompt-subnav';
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
  return promptPageMetadata(
    id,
    (name) => `${name ?? 'Prompt'} · Git for Prompts`,
    'Prompt · Git for Prompts'
  );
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
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/90 pb-5 gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="type-page-title text-zinc-100 truncate">{prompt.name}</h1>
            {hasVersions && (
              <span className="type-label font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-lg shrink-0">
                v{allVersions[0].versionNumber}
              </span>
            )}
          </div>
          {prompt.description && (
            <p className="type-small text-zinc-400 mt-1">{prompt.description}</p>
          )}
        </div>
        <Link
          href={`/dashboard/prompts/${id}/edit`}
          id="new-version-btn"
          className="min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-semibold shadow-xs btn-interactive inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <span>+ Save New Version</span>
        </Link>
      </div>

      {/* Navigation tabs */}
      <PromptSubnav promptId={id} testCount={testCaseCount} />

      {/* Main content */}
      {hasVersions ? (
        <PromptDetailClient
          promptId={id}
          versions={allVersions}
          totalVersionCount={totalVersionCount}
          initialActiveVersionId={activeVersion?.id}
          isPublic={prompt.isPublic}
        />
      ) : (
        <div className="p-12 text-center border border-zinc-800/90 rounded-2xl bg-bg-card space-y-4">
          <p className="type-small text-zinc-400 font-mono">No versions created yet for this prompt bundle.</p>
          <Link
            href={`/dashboard/prompts/${id}/edit`}
            className="inline-flex items-center justify-center min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-semibold shadow-xs btn-interactive"
          >
            + Create First Version
          </Link>
        </div>
      )}
    </div>
  );
}
