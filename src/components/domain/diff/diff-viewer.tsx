'use client';

import { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { GFP_THEME_NAME, GFP_LINE_NUMBER_OPTIONS, registerGfpTheme } from '@/lib/monaco-theme';

// Monaco DiffEditor must be dynamically imported — relies on browser APIs not available during SSR.
// Extracting the named export via .then() is required because next/dynamic expects a default export.
const MonacoDiffEditor = dynamic(
  () => import('@monaco-editor/react').then((mod) => ({ default: mod.DiffEditor })),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex items-center justify-center bg-bg-panel type-small text-zinc-500"
        style={{ height: '500px' }}
      >
        Loading diff…
      </div>
    ),
  }
);

interface StandaloneDiffEditor {
  getLineChanges(): Array<{
    originalStartLineNumber: number;
    originalEndLineNumber: number;
    modifiedStartLineNumber: number;
    modifiedEndLineNumber: number;
  }> | null;
  onDidUpdateDiff(listener: () => void): { dispose(): void };
}

interface DiffStats {
  added: number;
  removed: number;
}

export interface DiffViewerProps {
  originalContent: string;
  modifiedContent: string;
  originalLabel: string;
  modifiedLabel: string;
  height?: string;
}

export function DiffViewer({
  originalContent,
  modifiedContent,
  originalLabel,
  modifiedLabel,
  height = '600px',
}: DiffViewerProps) {
  const [stats, setStats] = useState<DiffStats | null>(null);

  const handleMount = useCallback((editor: StandaloneDiffEditor) => {
    function computeStats() {
      const changes = editor.getLineChanges();
      if (!changes) return;

      let added = 0;
      let removed = 0;

      for (const change of changes) {
        // modifiedEndLineNumber < modifiedStartLineNumber means a pure deletion (no additions in that hunk)
        if (change.modifiedEndLineNumber >= change.modifiedStartLineNumber) {
          added += change.modifiedEndLineNumber - change.modifiedStartLineNumber + 1;
        }
        // originalEndLineNumber < originalStartLineNumber means a pure insertion (no removals in that hunk)
        if (change.originalEndLineNumber >= change.originalStartLineNumber) {
          removed += change.originalEndLineNumber - change.originalStartLineNumber + 1;
        }
      }

      setStats({ added, removed });
    }

    editor.onDidUpdateDiff(computeStats);
    // Monaco fires onDidUpdateDiff asynchronously after initial render — call once immediately
    // in case the diff is already computed by the time we mount.
    computeStats();
  }, []);

  const noChanges = stats !== null && stats.added === 0 && stats.removed === 0;

  return (
    <div className="flex flex-col font-sans panel overflow-hidden">
      <div className="flex items-center gap-4 border-b border-white/10 bg-bg-panel px-4 py-2.5 min-h-11">
        {stats === null ? (
          <span className="type-small text-zinc-500 animate-pulse">Computing diff…</span>
        ) : noChanges ? (
          <span className="type-small text-zinc-400">Identical — no changes between these versions</span>
        ) : (
          <>
            <span className="type-small type-number text-emerald-400">
              +{stats.added} {stats.added === 1 ? 'line' : 'lines'} added
            </span>
            <span className="type-small text-zinc-600" aria-hidden="true">·</span>
            <span className="type-small type-number text-rose-400">
              −{stats.removed} {stats.removed === 1 ? 'line' : 'lines'} removed
            </span>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 divide-x divide-white/10 border-b border-white/10 bg-bg-panel">
        <div className="px-4 py-2">
          <span className="type-label text-zinc-300 truncate block" title={originalLabel}>
            {originalLabel}
          </span>
        </div>
        <div className="px-4 py-2">
          <span className="type-label text-zinc-300 truncate block" title={modifiedLabel}>
            {modifiedLabel}
          </span>
        </div>
      </div>

      <div className="overflow-hidden bg-bg-card">
        <MonacoDiffEditor
          height={height}
          language="plaintext"
          theme={GFP_THEME_NAME}
          beforeMount={registerGfpTheme}
          original={originalContent}
          modified={modifiedContent}
          onMount={handleMount}
          options={{
            readOnly: true,
            renderSideBySide: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            fontFamily: '"JetBrains Mono", "Fira Code", Menlo, monospace',
            fontSize: 13,
            lineHeight: 22,
            padding: { top: 12, bottom: 12 },
            scrollbar: { vertical: 'auto', horizontal: 'auto' },
            glyphMargin: false,
            folding: false,
            ...GFP_LINE_NUMBER_OPTIONS,
            enableSplitViewResizing: true,
            renderIndicators: true,
            ignoreTrimWhitespace: false,
          }}
        />
      </div>
    </div>
  );
}
