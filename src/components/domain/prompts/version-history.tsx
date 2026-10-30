'use client';

import { useTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { restoreVersion } from '@/lib/actions/versions';
import { RelativeTime } from '@/components/layout/relative-time';
import type { InferSelectModel } from 'drizzle-orm';
import type { versions } from '@/db/schema';

type Version = InferSelectModel<typeof versions>;

interface VersionHistoryProps {
  promptId: string;
  versions: Version[];
  activeVersionId?: string;
  onVersionSelect?: (versionId: string) => void;
}

export function VersionHistory({
  promptId,
  versions,
  activeVersionId,
  onVersionSelect,
}: VersionHistoryProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleRestore(versionId: string) {
    if (confirmRestoreId !== versionId) {
      setConfirmRestoreId(versionId);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const newVersion = await restoreVersion({ versionId, promptId });
        setConfirmRestoreId(null);
        onVersionSelect?.(newVersion.id);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Restore failed');
      }
    });
  }

  if (versions.length === 0) {
    return (
      <div className="py-8 text-center text-zinc-400 font-sans">
        <p className="type-small">No versions yet.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col divide-y divide-white/10 font-sans">
      {error && (
        <p role="alert" className="type-small text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2 mb-2">
          {error}
        </p>
      )}

      {versions.map((v, idx) => {
        const isActive = v.id === activeVersionId;
        const isLatest = idx === 0;
        const isConfirming = confirmRestoreId === v.id;

        return (
          <div
            key={v.id}
            className={`py-3 pl-3 border-l-2 transition-colors ${
              isActive
                ? 'border-l-blue-400/70'
                : 'border-l-transparent hover:border-l-zinc-700'
            }`}
          >
            <button
              type="button"
              onClick={() => onVersionSelect?.(v.id)}
              className="w-full text-left cursor-pointer space-y-1.5 min-h-11 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              <div className="flex items-center justify-between">
                <span className="type-label type-number bg-bg-panel text-zinc-100 border border-white/10 px-2 py-0.5 rounded-md">
                  v{v.versionNumber}
                </span>
                <span className="type-label type-number text-zinc-400">
                  <RelativeTime date={v.createdAt} />
                </span>
              </div>
              <p className="type-small font-semibold text-zinc-100 truncate">
                {v.commitMessage || <span className="text-zinc-500 italic font-normal">No commit message</span>}
              </p>
              {v.bundle && (() => {
                const label = `${v.bundle.modelConfig?.provider ?? ''}/${v.bundle.modelConfig?.model ?? ''}`;
                return label !== '/' ? (
                  <span className="type-label text-zinc-300 bg-bg-panel border border-white/10 px-2 py-0.5 rounded-md inline-block font-mono text-xs">
                    {label}
                  </span>
                ) : null;
              })()}
            </button>

            {!isLatest && (
              <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between">
                {isConfirming ? (
                  <>
                    <span className="text-zinc-300 type-label">Restore v{v.versionNumber}?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestore(v.id)}
                        disabled={isPending}
                        className="btn-danger btn-interactive"
                      >
                        {isPending ? 'Restoring…' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(null)}
                        disabled={isPending}
                        className="btn-ghost"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRestore(v.id)}
                    className="min-h-11 type-label text-zinc-400 hover:text-zinc-100 tab-interactive"
                  >
                    Restore this version
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
