'use client';

import { useState } from 'react';
import { DEFAULT_GROQ_EXECUTION_MODEL, type Version } from '@gfp/core';
import { PromptReadOnlyViewer } from './prompt-read-only-viewer';
import { VersionHistory } from './version-history';
import { DeletePromptButton } from './delete-prompt-button';

interface PromptDetailClientProps {
  promptId: string;
  versions: Version[];
  totalVersionCount: number;
  initialActiveVersionId?: string;
}

export function PromptDetailClient({
  promptId,
  versions,
  totalVersionCount,
  initialActiveVersionId,
}: PromptDetailClientProps) {
  const [selectedId, setSelectedId] = useState(initialActiveVersionId);

  const activeVersion = versions.find((v) => v.id === selectedId) ?? versions[0];
  const bundle = activeVersion?.bundle;
  const modelConfig = bundle?.modelConfig;
  const responseFormatType = bundle?.responseFormat?.type ?? 'text';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start font-sans">
      <div className="space-y-4 min-w-0">
        {activeVersion && (
          <PromptReadOnlyViewer
            key={activeVersion.id}
            bundle={activeVersion.bundle}
            height="calc(100vh - 280px)"
          />
        )}
      </div>

      <div className="flex flex-col gap-4 font-sans panel p-4 md:p-5 min-w-0">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 font-sans">
            <h2 className="type-label text-zinc-100">Version timeline</h2>
            <span className="type-label font-semibold bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md type-number shrink-0">
              {totalVersionCount} {totalVersionCount === 1 ? 'snapshot' : 'snapshots'}
            </span>
          </div>
          {totalVersionCount > versions.length && (
            <p className="type-label text-zinc-400">
              Showing latest {versions.length} of {totalVersionCount}
            </p>
          )}
          <VersionHistory
            promptId={promptId}
            versions={versions}
            activeVersionId={activeVersion?.id}
            onVersionSelect={setSelectedId}
          />
        </div>

        {modelConfig && (
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <h3 className="type-label text-zinc-400">Version model settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3">
              <div className="min-w-0">
                <span className="text-zinc-500 block type-label">Provider</span>
                <span className="text-zinc-100 font-semibold type-small break-words">
                  {modelConfig.provider ?? 'groq'}
                </span>
              </div>
              <div className="min-w-0">
                <span className="text-zinc-500 block type-label">Model</span>
                <span className="text-zinc-100 font-semibold type-small break-all">
                  {modelConfig.model ?? DEFAULT_GROQ_EXECUTION_MODEL}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block type-label">Temperature</span>
                <span className="text-zinc-100 font-semibold type-number type-small">
                  {modelConfig.temperature ?? 0.7}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block type-label">Max tokens</span>
                <span className="text-zinc-100 font-semibold type-number type-small">
                  {modelConfig.maxTokens ?? 1024}
                </span>
              </div>
              <div>
                <span className="text-zinc-500 block type-label">Response format</span>
                <span className="text-zinc-100 font-semibold font-mono text-xs">
                  {responseFormatType}
                </span>
              </div>
              {modelConfig.topP !== undefined && (
                <div>
                  <span className="text-zinc-500 block type-label">Top P</span>
                  <span className="text-zinc-100 font-semibold type-number type-small">
                    {modelConfig.topP}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-white/10">
          <DeletePromptButton promptId={promptId} />
        </div>
      </div>
    </div>
  );
}
