import Link from 'next/link';
import { CompareRunner } from '@/components/domain/diff/compare-runner';
import {
  loadPromptPage,
  getVersionSummaries,
  getVersionCount,
  getTestCaseCount,
  promptPageMetadata,
} from '@/lib/prompt-page';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(
    id,
    (name) => (name ? `Compare — ${name}` : 'Compare'),
    'Compare · Git for Prompts'
  );
}

export default async function ComparePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const page = await loadPromptPage(id);
  if (!page) return null;

  const { prompt } = page;

  const allVersions = await getVersionSummaries(id);

  const [totalVersionCount, testCaseCount] = await Promise.all([
    getVersionCount(id),
    getTestCaseCount(id),
  ]);

  const hasEnoughVersions = allVersions.length >= 2;

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-zinc-800/90 pb-5 gap-3">
        <div className="space-y-2 font-mono">
          <Link
            href={`/dashboard/prompts/${id}`}
            className="text-xs font-mono font-bold text-zinc-400 hover:text-zinc-100 transition-colors flex items-center gap-1 w-fit"
          >
            <span>←</span>
            <span>Back to Studio ({prompt.name})</span>
          </Link>
          <h1 className="text-2xl font-bold font-mono text-zinc-100">A/B Compare Runner</h1>
        </div>
        {hasEnoughVersions && (
          <span className="shrink-0 font-mono text-xs bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2.5 py-0.5 rounded-lg font-bold w-fit">
            {totalVersionCount > allVersions.length
              ? `latest ${allVersions.length} of ${totalVersionCount} snapshots`
              : `${totalVersionCount} snapshots`}
          </span>
        )}
      </div>

      {!hasEnoughVersions ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800/90 py-16 text-center text-zinc-400 font-mono bg-bg-card">
          <h2 className="text-sm font-bold text-zinc-200 mb-1">Need at least 2 commit snapshots</h2>
          <p className="text-xs text-zinc-500 mb-5 font-sans">Create another version of this prompt bundle to compare outputs in parallel.</p>
          <Link href={`/dashboard/prompts/${id}/edit`} className="px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold rounded-xl btn-interactive">
            + Create New Version
          </Link>
        </div>
      ) : testCaseCount === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800/90 py-16 text-center text-zinc-400 font-mono bg-bg-card">
          <h2 className="text-sm font-bold text-zinc-200 mb-1">No test cases created yet</h2>
          <p className="text-xs text-zinc-500 mb-5 font-sans">Add test cases with input variables to run side-by-side output comparisons.</p>
          <Link href={`/dashboard/prompts/${id}/tests`} className="px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold rounded-xl btn-interactive">
            + Add Test Cases
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-800/90 bg-bg-card shadow-xl overflow-hidden p-6">
          <CompareRunner
            promptId={id}
            versions={allVersions}
            testCaseCount={testCaseCount}
          />
        </div>
      )}
    </div>
  );
}
