'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { CompareVerdict } from '@gfp/core';
import type { EvalProviderConfig, ProviderOverrides, SupportedProvider } from '@/lib/ai-provider';

export function formatTokensCount(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString() : 'unknown';
}

export function formatDurationMs(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown';
  if (value >= 1000) return `${(value / 1000).toFixed(2)}s`;
  return `${Math.round(value)}ms`;
}

export function formatPercent(ratio: number | null | undefined): string {
  if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return '—';
  return `${Math.round(ratio * 100)}%`;
}

export function formatSignedPoints(points: number): string {
  const rounded = Math.round(points * 10) / 10;
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

export function VerdictBadge({ verdict }: { verdict: CompareVerdict }) {
  switch (verdict) {
    case 'BETTER':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 type-label font-semibold">
          BETTER
        </span>
      );
    case 'WORSE':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 type-label font-semibold">
          WORSE
        </span>
      );
    case 'UNRELIABLE':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 type-label font-semibold">
          UNRELIABLE
        </span>
      );
    case 'CANT_TELL':
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-zinc-500/10 border-zinc-700 text-zinc-200 type-label font-semibold">
          CAN&apos;T TELL
        </span>
      );
  }
}

export function HeldOutWarningBanner({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <div
      role="alert"
      className="panel p-4 border-amber-500/30 bg-amber-500/10 flex items-start gap-3"
    >
      <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" strokeWidth={1.5} />
      <div className="space-y-1">
        <p className="type-small font-semibold text-amber-200">
          Held-out set evaluated {count} times — overfitting risk
        </p>
        <p className="type-small text-amber-300/90">
          Running the held-out split more than once leaks test-set feedback into tuning. Keep routine
          iterations on the dev split and reserve held-out for final confirmation.
        </p>
      </div>
    </div>
  );
}

export function CostDurationSummary({
  tokensIn,
  tokensOut,
  durationMs,
}: {
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 type-small text-zinc-400">
      <span>
        Tokens in:{' '}
        <span className="type-number text-zinc-200 font-semibold">
          {formatTokensCount(tokensIn)}
        </span>
      </span>
      <span>
        Tokens out:{' '}
        <span className="type-number text-zinc-200 font-semibold">
          {formatTokensCount(tokensOut)}
        </span>
      </span>
      <span>
        Duration:{' '}
        <span className="type-number text-zinc-200 font-semibold">
          {formatDurationMs(durationMs)}
        </span>
      </span>
    </div>
  );
}

const PROVIDER_OPTIONS: { value: SupportedProvider; label: string }[] = [
  { value: 'groq', label: 'Groq' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'ollama', label: 'Ollama (local)' },
];

export function ProviderOverridesControl({
  defaultProviders,
  value,
  onChange,
  judgeOnly = false,
  disabled = false,
}: {
  defaultProviders: EvalProviderConfig;
  value: ProviderOverrides;
  onChange: (next: ProviderOverrides) => void;
  judgeOnly?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const activeExecProvider = value.execProvider ?? defaultProviders.exec.provider;
  const activeExecModel = value.execModel || defaultProviders.exec.model;
  const activeJudgeProvider = value.judgeProvider ?? defaultProviders.judge.provider;
  const activeJudgeModel = value.judgeModel || defaultProviders.judge.model;

  return (
    <div className="border-t border-zinc-800/80 pt-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 min-h-11 px-2 -ml-2 rounded-lg type-label text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel tab-interactive"
      >
        <SlidersHorizontal className="w-4 h-4" strokeWidth={1.5} />
        <span>
          {judgeOnly
            ? `Judge: ${activeJudgeProvider} / ${activeJudgeModel}`
            : `Execution: ${activeExecProvider} / ${activeExecModel} · Judge: ${activeJudgeProvider} / ${activeJudgeModel}`}
        </span>
        {open ? (
          <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
        ) : (
          <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
        )}
      </button>

      {open && (
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-zinc-800/60">
          {!judgeOnly && (
            <div className="space-y-3">
              <div className="type-label text-zinc-300 font-semibold">Execution model override</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 block">
                  <span className="type-label text-zinc-400 block">Provider</span>
                  <select
                    value={value.execProvider ?? ''}
                    disabled={disabled}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        execProvider: e.target.value
                          ? (e.target.value as SupportedProvider)
                          : undefined,
                      })
                    }
                    className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="">Default ({defaultProviders.exec.provider})</option>
                    {PROVIDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5 block">
                  <span className="type-label text-zinc-400 block">Model ID</span>
                  <input
                    type="text"
                    value={value.execModel ?? ''}
                    disabled={disabled}
                    placeholder={defaultProviders.exec.model}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        execModel: e.target.value.trim() ? e.target.value : undefined,
                      })
                    }
                    className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/50"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="type-label text-zinc-300 font-semibold">Judge model override</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1.5 block">
                <span className="type-label text-zinc-400 block">Provider</span>
                <select
                  value={value.judgeProvider ?? ''}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      judgeProvider: e.target.value
                        ? (e.target.value as SupportedProvider)
                        : undefined,
                    })
                  }
                  className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/50"
                >
                  <option value="">Default ({defaultProviders.judge.provider})</option>
                  {PROVIDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 block">
                <span className="type-label text-zinc-400 block">Model ID</span>
                <input
                  type="text"
                  value={value.judgeModel ?? ''}
                  disabled={disabled}
                  placeholder={defaultProviders.judge.model}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      judgeModel: e.target.value.trim() ? e.target.value : undefined,
                    })
                  }
                  className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/50"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
