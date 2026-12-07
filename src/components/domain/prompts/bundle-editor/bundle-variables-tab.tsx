'use client';

import { Braces } from 'lucide-react';

interface BundleVariablesTabProps {
  detectedVariables: string[];
  minHeight?: string;
}

export function BundleVariablesTab({ detectedVariables, minHeight = '680px' }: BundleVariablesTabProps) {
  return (
    <div className="p-6 bg-bg-card font-sans" style={{ minHeight }}>
      {detectedVariables.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Braces className="h-8 w-8 text-zinc-500 mb-3" strokeWidth={1.5} />
          <p className="type-small text-zinc-300">No variables detected yet.</p>
          <p className="type-small text-zinc-400 mt-1">
            Use <code className="font-mono bg-bg-panel border border-white/10 px-1.5 py-0.5 rounded-md text-zinc-200">{'{{variable_name}}'}</code> in your template.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 max-w-md">
          <p className="type-small text-zinc-400">
            {detectedVariables.length} variable{detectedVariables.length !== 1 ? 's' : ''} extracted from this prompt:
          </p>
          <div className="flex flex-wrap gap-2">
            {detectedVariables.map((v) => (
              <span
                key={v}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-bg-panel border border-white/10 type-label text-zinc-200 font-mono"
              >
                <span className="text-zinc-500">{'{{'}</span>
                {v}
                <span className="text-zinc-500">{'}}'}</span>
              </span>
            ))}
          </div>
          <div className="pt-3.5 border-t border-white/10 type-label text-zinc-400 space-y-1">
            <span className="block">Interpolate via REST API:</span>
            <code className="font-mono text-xs text-zinc-200 block break-all">
              GET /api/v1/prompts/ID/latest?variables[user_name]=example
            </code>
          </div>
        </div>
      )}
    </div>
  );
}
