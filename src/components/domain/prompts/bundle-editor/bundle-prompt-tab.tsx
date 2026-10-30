'use client';

import type { PromptBundle } from '@gfp/core';
import { MonacoPromptEditor } from '../monaco-prompt-editor';

interface BundlePromptTabProps {
  bundle: PromptBundle;
  onChange: (updater: (prev: PromptBundle) => PromptBundle) => void;
  height?: string;
}

export function BundlePromptTab({ bundle, onChange, height = '340px' }: BundlePromptTabProps) {
  return (
    <div className="flex flex-col divide-y divide-white/10 font-sans bg-bg-card">
      <div>
        <div className="flex items-center gap-2.5 px-4 py-2.5 bg-bg-panel border-b border-white/10 flex-wrap">
          <span className="type-label text-zinc-100">System prompt</span>
          <span className="type-small text-zinc-400">Sets rules, output schema, and role</span>
        </div>
        <div role="region" aria-label="System prompt editor">
          <MonacoPromptEditor
            height={height}
            value={bundle.systemPrompt ?? ''}
            onChange={(val) => onChange((prev) => ({ ...prev, systemPrompt: val }))}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2.5 px-4 py-2.5 bg-bg-panel border-b border-white/10 flex-wrap">
          <span className="type-label text-zinc-100">User template</span>
          <span className="type-small text-zinc-400">
            Supports <code className="font-mono text-xs text-zinc-200">{'{{variable}}'}</code> placeholders
          </span>
        </div>
        <div role="region" aria-label="User template editor">
          <MonacoPromptEditor
            height={height}
            value={bundle.userTemplate ?? ''}
            onChange={(val) => onChange((prev) => ({ ...prev, userTemplate: val }))}
          />
        </div>
      </div>
    </div>
  );
}
