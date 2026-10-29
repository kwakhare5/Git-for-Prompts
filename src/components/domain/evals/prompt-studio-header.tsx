import Link from 'next/link';
import { PromptSubnav } from '@/components/domain/prompts/prompt-subnav';

interface PromptStudioHeaderProps {
  promptId: string;
  promptName: string;
  description: string | null;
  latestVersionNumber: number | null;
  testCount: number;
}

export function PromptStudioHeader({
  promptId,
  promptName,
  description,
  latestVersionNumber,
  testCount,
}: PromptStudioHeaderProps) {
  return (
    <>
      <div className="flex items-center justify-between border-b border-zinc-800/90 pb-5 gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="type-page-title text-zinc-100 truncate">{promptName}</h1>
            {latestVersionNumber !== null && (
              <span className="type-label font-semibold bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-md shrink-0">
                v{latestVersionNumber}
              </span>
            )}
          </div>
          {description && <p className="type-small text-zinc-400 mt-1">{description}</p>}
        </div>
        <Link
          href={`/dashboard/prompts/${promptId}/edit`}
          className="btn-primary btn-interactive shrink-0"
        >
          <span>+ Save New Version</span>
        </Link>
      </div>

      <PromptSubnav promptId={promptId} testCount={testCount} />
    </>
  );
}
