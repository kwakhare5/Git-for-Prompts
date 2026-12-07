'use client';

import { useState, useTransition, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createVersion } from '@/lib/actions/versions';
import { extractVariables, createBundleFromLegacy } from '@gfp/core';
import type { PromptBundle } from '@gfp/core';
import { BundleEditor } from './bundle-editor';
import { MonacoPromptEditor } from './monaco-prompt-editor';

interface PromptEditorProps {
  promptId: string;
  initialContent: string;
  initialBundle?: PromptBundle | null;
  height?: string;
}

type EditorMode = 'v1' | 'v2';

export function PromptEditor({
  promptId,
  initialContent,
  initialBundle = null,
  height = '500px',
}: PromptEditorProps) {
  const router = useRouter();
  const [mode, setMode] = useState<EditorMode>(initialBundle ? 'v2' : 'v1');
  const [content, setContent] = useState(initialContent);
  const [draftBundle, setDraftBundle] = useState<PromptBundle | null>(initialBundle);
  const [commitMessage, setCommitMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty =
    mode === 'v1'
      ? content !== initialContent
      : JSON.stringify(draftBundle) !== JSON.stringify(initialBundle);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const charCount = content.length;
  const tokenEstimate = Math.ceil(charCount / 4);
  const detectedVariables = useMemo(() => extractVariables(content), [content]);

  function switchToV2() {
    setDraftBundle((prev) => {
      if (prev) {
        return { ...prev, userTemplate: content || prev.userTemplate };
      }
      return createBundleFromLegacy(content);
    });
    setMode('v2');
  }

  function switchToV1() {
    if (draftBundle?.userTemplate) {
      setContent(draftBundle.userTemplate);
    }
    setMode('v1');
  }

  function executeSaveVersion(params: Parameters<typeof createVersion>[0]) {
    setError(null);
    startTransition(async () => {
      try {
        await createVersion(params);
        router.push(`/dashboard/prompts/${promptId}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save version');
      }
    });
  }

  function handleSaveV1() {
    executeSaveVersion({
      promptId,
      content,
      commitMessage: commitMessage.trim() || undefined,
    });
  }

  function handleSaveV2(bundle: PromptBundle, msg: string) {
    executeSaveVersion({
      promptId,
      bundle,
      commitMessage: msg.trim() || undefined,
    });
  }

  const modeSwitcher = (
    <div className="flex items-center gap-2 type-label mb-1">
      <span className="text-zinc-400">Editor mode:</span>
      <button
        id="editor-mode-v1"
        type="button"
        onClick={switchToV1}
        className={`min-h-11 px-3 rounded-lg font-semibold tab-interactive border ${
          mode === 'v1'
            ? 'bg-primary text-primary-foreground border-blue-400/35'
            : 'text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-bg-panel'
        }`}
      >
        Raw Text
      </button>
      <button
        id="editor-mode-v2"
        type="button"
        onClick={switchToV2}
        className={`min-h-11 px-3 rounded-lg font-semibold tab-interactive border ${
          mode === 'v2'
            ? 'bg-primary text-primary-foreground border-blue-400/35'
            : 'text-zinc-400 hover:text-zinc-200 border-transparent hover:bg-bg-panel'
        }`}
      >
        Bundle Editor
      </button>
    </div>
  );

  if (mode === 'v2') {
    return (
      <div className="flex flex-col gap-2 font-sans">
        {modeSwitcher}

        <BundleEditor
          initialBundle={draftBundle ?? createBundleFromLegacy(content)}
          onChange={setDraftBundle}
          onSave={handleSaveV2}
          onCancel={() => router.back()}
          isPending={isPending}
          height={height}
        />

        {error && (
          <p role="alert" className="type-small text-rose-300 px-1">{error}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 font-sans">
      {modeSwitcher}

      <div className="panel overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center gap-3 bg-bg-panel border-b border-white/10 px-4 py-2.5">
          <div className="flex flex-col min-w-0 mr-auto">
            <span className="type-small text-zinc-200 font-semibold">prompt.txt</span>
            {isDirty && (
              <span className="type-label text-amber-300">Unsaved changes</span>
            )}
          </div>

          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <input
              id="commit-message"
              type="text"
              placeholder='Commit message (e.g. "Lowered temperature to 0.2")'
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              maxLength={500}
              className="flex-1 min-h-11 type-small bg-bg-card border border-white/10 rounded-lg px-3 text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                id="save-version-btn"
                type="button"
                onClick={handleSaveV1}
                disabled={isPending || !content.trim()}
                className="btn-primary btn-interactive disabled:opacity-50"
              >
                {isPending ? 'Saving…' : 'Save Version'}
              </button>
              <button
                type="button"
                onClick={() => router.back()}
                disabled={isPending}
                className="btn-ghost tab-interactive"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>

        <div role="region" aria-label="Prompt content editor">
          <MonacoPromptEditor height={height} value={content} onChange={setContent} />
        </div>
      </div>

      <div className="flex flex-col gap-1.5 px-1">
        <div className="flex items-center justify-between type-label text-zinc-400">
          <span className="type-number">{charCount.toLocaleString()} chars · ~{tokenEstimate.toLocaleString()} tokens</span>
          {error && <p role="alert" className="type-small text-rose-300">{error}</p>}
        </div>

        {detectedVariables.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-zinc-400 type-label">Detected variables:</span>
            {detectedVariables.map((v) => (
              <span key={v} className="type-label bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md font-mono text-xs">
                {'{{'}{v}{'}}'}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
