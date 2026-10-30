import Link from 'next/link';
import { PromptSubnav } from '@/components/domain/prompts/prompt-subnav';

interface PromptStudioHeaderProps {
  promptId: string;
  promptName: string;
  description: string | null;
  latestVersionNumber: number | null;
  testCount: number;
  actionVariant?: 'primary' | 'secondary' | 'none';
}

export function PromptStudioHeader({
  promptId,
  promptName,
  description,
  latestVersionNumber,
  testCount,
  actionVariant = 'secondary',
}: PromptStudioHeaderProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between border-b border-white/10 pb-4 gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="type-page-title text-zinc-100 truncate">{promptName}</h1>
            {latestVersionNumber !== null && (
              <span className="type-label font-semibold bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md shrink-0">
                v{latestVersionNumber}
              </span>
            )}
          </div>
          {description && <p className="type-small text-zinc-400 mt-1">{description}</p>}
        </div>

        {actionVariant !== 'none' && (
          <Link
            href={`/dashboard/prompts/${promptId}/edit`}
            id={actionVariant === 'primary' ? 'new-version-btn' : undefined}
            className={`${
              actionVariant === 'primary' ? 'btn-primary' : 'btn-secondary'
            } btn-interactive shrink-0`}
          >
            <span>+ Save new version</span>
          </Link>
        )}
      </div>

      <PromptSubnav promptId={promptId} testCount={testCount} />
    </>
  );
}
