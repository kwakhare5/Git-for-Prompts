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
          <Braces className="h-8 w-8 text-zinc-600 mb-3" strokeWidth={1.5} />
          <p className="type-small text-zinc-400">No variables detected yet.</p>
          <p className="type-small text-zinc-500 mt-1 font-sans">
            Use <code className="font-mono bg-bg-page border border-zinc-800 px-1.5 py-0.5 rounded-md text-emerald-400">{'{{variable_name}}'}</code> in your user templates.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 max-w-md">
          <p className="type-small text-zinc-400">
            {detectedVariables.length} variable{detectedVariables.length !== 1 ? 's' : ''} extracted across prompt template:
          </p>
          <div className="flex flex-wrap gap-2">
            {detectedVariables.map((v) => (
              <span
                key={v}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 type-label text-emerald-300 font-semibold"
              >
                <span className="opacity-40">{'{{'}</span>
                {v}
                <span className="opacity-40">{'}}'}</span>
              </span>
            ))}
          </div>
          <div className="pt-3.5 border-t border-zinc-800/60 type-label text-zinc-400">
            <span>Interpolate via REST API:</span>
            <code className="font-mono text-emerald-400 block mt-1 break-all">POST /api/v1/prompts/ID/latest?vars[user_name]=Karan</code>
          </div>
        </div>
      )}
    </div>
  );
}
