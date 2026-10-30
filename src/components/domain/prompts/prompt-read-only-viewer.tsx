'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { MonacoPromptEditor } from './monaco-prompt-editor';

interface PromptReadOnlyViewerProps {
  content: string;
  systemPrompt?: string;
  height?: string;
}

export function PromptReadOnlyViewer({
  content,
  systemPrompt,
  height = '500px',
}: PromptReadOnlyViewerProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const textToCopy = systemPrompt ? `${systemPrompt}\n\n---\n\n${content}` : content;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      toast.success('Prompt copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Unable to copy to clipboard');
    }
  }

  return (
    <div className="flex flex-col gap-4 font-sans">
      {systemPrompt && (
        <div className="panel overflow-hidden flex flex-col">
          <div className="flex items-center justify-between bg-bg-panel border-b border-white/10 px-4 py-2.5 min-h-11">
            <span className="type-small text-zinc-200 font-semibold">System prompt</span>
            <span className="type-label text-zinc-400 bg-bg-card border border-white/10 px-2 py-0.5 rounded-md">
              read-only
            </span>
          </div>
          <pre className="p-4 font-mono text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap break-words bg-bg-card max-h-60 overflow-y-auto">
            {systemPrompt}
          </pre>
        </div>
      )}

      <div className="panel overflow-hidden flex flex-col">
        <div className="flex items-center gap-3 bg-bg-panel border-b border-white/10 px-4 py-2.5 min-h-11">
          <span className="type-small text-zinc-200 font-semibold mr-auto">
            {systemPrompt ? 'User template' : 'Prompt content'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="type-small text-blue-300 hover:text-blue-200 font-semibold tab-interactive cursor-pointer inline-flex items-center min-h-11 px-2"
              aria-label="Copy prompt to clipboard"
            >
              {copied ? 'Copied' : 'Copy text'}
            </button>
            <span className="type-label text-zinc-400 bg-bg-card border border-white/10 px-2 py-0.5 rounded-md">
              read-only
            </span>
          </div>
        </div>
        <div role="region" aria-label="Prompt content (read-only)">
          <MonacoPromptEditor value={content} height={height} readOnly />
        </div>
      </div>
    </div>
  );
}
