'use client';

import { useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DEFAULT_GROQ_EXECUTION_MODEL, type PromptBundle } from '@gfp/core';
import { PromptReadOnlyViewer } from './prompt-read-only-viewer';
import { VersionHistory } from './version-history';
import { deletePrompt } from '@/lib/actions/prompts';
import { Copy, Check, Trash2, Code } from 'lucide-react';
import type { InferSelectModel } from 'drizzle-orm';
import type { versions } from '@/db/schema';

const emptySubscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getSSROrigin = () => '';
const getHydrated = () => true;
const getSSRHydrated = () => false;

type Version = InferSelectModel<typeof versions>;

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
  const router = useRouter();
  const [selectedId, setSelectedId] = useState(initialActiveVersionId);
  const [deleting, startDelete] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const origin = useSyncExternalStore(emptySubscribe, getOrigin, getSSROrigin);
  const hydrated = useSyncExternalStore(emptySubscribe, getHydrated, getSSRHydrated);

  const activeVersion = versions.find((v) => v.id === selectedId) ?? versions[0];
  const bundle = (activeVersion?.bundle as PromptBundle | null) ?? null;
  const modelConfig = bundle?.modelConfig;

  const curlSnippet = `curl -X GET "${origin}/api/v1/prompts/${promptId}/latest" \\\n  -H "Authorization: Bearer gfp_live_YOUR_KEY"`;

  function handleDelete() {
    if (!confirm('Delete this prompt and all of its versions? This cannot be undone.')) return;
    setActionError(null);
    startDelete(async () => {
      try {
        await deletePrompt({ promptId });
        router.push('/dashboard');
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to delete prompt');
      }
    });
  }

  async function handleCopyCurl() {
    try {
      await navigator.clipboard.writeText(curlSnippet);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    } catch {
      setActionError('Unable to copy cURL command');
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-5 items-start font-sans">
      <div className="space-y-4 min-w-0">
        {activeVersion && (
          <PromptReadOnlyViewer
            key={activeVersion.id}
            content={activeVersion.content}
            systemPrompt={bundle?.systemPrompt || undefined}
            height="calc(100vh - 280px)"
          />
        )}
      </div>

      <div className="flex flex-col gap-4 font-sans panel p-4 md:p-5 min-w-0">
        {actionError && (
          <p role="alert" className="type-small text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
            {actionError}
          </p>
        )}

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
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-white/10 space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="type-label text-zinc-400 flex items-center gap-1.5">
              <Code className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} /> Fetch via API (cURL)
            </span>
            <button
              type="button"
              onClick={handleCopyCurl}
              className="type-small text-blue-300 hover:text-blue-200 font-semibold cursor-pointer inline-flex items-center gap-1 min-h-11 md:min-h-8 px-2"
            >
              {copiedCurl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.5} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              <span>{copiedCurl ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="bg-bg-panel p-3 border border-white/10 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto whitespace-pre-wrap break-all font-mono">
            {curlSnippet}
          </pre>
        </div>

        <div className="pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleDelete}
            disabled={!hydrated || deleting}
            className="w-full btn-danger btn-interactive"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>{deleting ? 'Deleting…' : 'Delete prompt'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
