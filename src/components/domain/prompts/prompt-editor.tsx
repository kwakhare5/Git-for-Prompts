'use client';

import { useState, useTransition, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { createVersion } from '@/lib/actions/versions';
import { GFP_THEME_NAME, registerGfpTheme, GFP_LINE_NUMBER_OPTIONS } from '@/lib/monaco-theme';
import { extractVariables, createBundleFromLegacy } from '@gfp/core';
import { BundleEditor } from './bundle-editor';
import { PromptReadOnlyViewer } from './prompt-read-only-viewer';
import type { PromptBundle } from '@gfp/core';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div
      className="flex items-center justify-center rounded-2xl bg-bg-page type-small text-zinc-400 font-mono skeleton border border-zinc-800/90"
      style={{ minHeight: '200px' }}
    >
      Loading editor…
    </div>
  ),
});

interface PromptEditorProps {
  promptId: string;
  initialContent: string;
  initialBundle?: PromptBundle | null;
  readOnly?: boolean;
  height?: string;
}

type EditorMode = 'v1' | 'v2';

export function PromptEditor({
  promptId,
  initialContent,
  initialBundle = null,
  readOnly = false,
  height = '500px',
}: PromptEditorProps) {
  const router = useRouter();
  const [mode, setMode] = useState<EditorMode>(initialBundle ? 'v2' : 'v1');
  const [content, setContent] = useState(initialContent);
  const [commitMessage, setCommitMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty = !readOnly && content !== initialContent;

  useEffect(() => {
    if (readOnly) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, readOnly]);

  const charCount = content.length;
  const tokenEstimate = Math.ceil(charCount / 4);
  const detectedVariables = useMemo(() => extractVariables(content), [content]);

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

  const defaultBundleForUpgrade = useMemo<PromptBundle>(
    () => createBundleFromLegacy(content),
    [content]
  );

  const handleEditorWillMount = registerGfpTheme;

  if (readOnly) {
    return <PromptReadOnlyViewer content={content} height={height} />;
  }

  if (mode === 'v2') {
    return (
      <div className="flex flex-col gap-2 font-sans">
        <div className="flex items-center gap-2 type-label mb-1">
          <span className="text-zinc-400">Editor mode:</span>
          <button
            id="editor-mode-v1"
            onClick={() => setMode('v1')}
            className="min-h-11 px-2.5 text-zinc-400 hover:text-zinc-200 tab-interactive"
          >
            Raw Text
          </button>
          <button
            id="editor-mode-v2"
            onClick={() => setMode('v2')}
            className="min-h-11 px-2.5 bg-blue-500/10 text-blue-300 border border-blue-500/20 font-semibold rounded-lg tab-interactive"
          >
            Bundle Editor
          </button>
        </div>

        <BundleEditor
          initialBundle={initialBundle ?? defaultBundleForUpgrade}
          onSave={handleSaveV2}
          onCancel={() => router.back()}
          isPending={isPending}
          height={height}
        />

        {error && (
          <p role="alert" className="type-small text-rose-300 px-1 font-mono">{error}</p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="rounded-2xl overflow-hidden border border-zinc-800/90 flex flex-col bg-bg-card shadow-xl">
        <div className="flex items-center gap-3 bg-bg-page border-b border-zinc-800/90 px-4 py-2.5">
          <div className="flex flex-col min-w-0 mr-auto font-mono">
            <span className="type-small text-zinc-200 font-semibold">prompt.bundle</span>
            {isDirty && (
              <span className="type-label text-amber-300">Unsaved Changes</span>
            )}
          </div>

          <div className="flex items-center gap-3 flex-1 max-w-xl font-mono">
            <input
              id="commit-message"
              type="text"
              placeholder='Commit message (e.g. "Lowered temperature to 0.2")'
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              maxLength={500}
              className="flex-1 min-h-11 type-small bg-bg-panel border border-zinc-800/60 rounded-lg px-3 text-zinc-100 placeholder:text-zinc-500 outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                id="save-version-btn"
                onClick={handleSaveV1}
                disabled={isPending || !content.trim()}
                className="min-h-11 px-3.5 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-mono font-semibold shadow-xs btn-interactive disabled:opacity-50"
              >
                {isPending ? 'Saving…' : 'Save Version'}
              </button>
              <button
                onClick={() => router.back()}
                disabled={isPending}
                className="min-h-11 px-3 type-small text-zinc-400 hover:text-zinc-200 tab-interactive"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>

        <div role="region" aria-label="Prompt content editor">
          <MonacoEditor
            height={height}
            language="plaintext"
            theme={GFP_THEME_NAME}
            beforeMount={handleEditorWillMount}
            value={content}
            onChange={(val) => setContent(val ?? '')}
            options={{
              minimap: { enabled: false },
              ...GFP_LINE_NUMBER_OPTIONS,
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              fontFamily: '"JetBrains Mono", "Fira Code", Menlo, monospace',
              fontSize: 13,
              lineHeight: 22,
              padding: { top: 12, bottom: 12 },
              renderLineHighlight: 'line',
              scrollbar: { vertical: 'auto', horizontal: 'auto', alwaysConsumeMouseWheel: false },
              overviewRulerLanes: 0,
              hideCursorInOverviewRuler: true,
              glyphMargin: false,
              folding: false,
              cursorBlinking: 'smooth',
            }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5 px-1 font-mono">
        <div className="flex items-center justify-between type-label text-zinc-400">
          <span className="type-number">{charCount.toLocaleString()} chars · ≈{tokenEstimate.toLocaleString()} tokens</span>
          {error && <p role="alert" className="type-small text-rose-300 font-mono">{error}</p>}
        </div>

        {detectedVariables.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-zinc-400 font-mono type-label">Extracted Variables:</span>
            {detectedVariables.map((v) => (
              <span key={v} className="font-mono type-label bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-lg font-semibold">
                {'{{'}{v}{'}}'}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
