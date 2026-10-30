'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { CompareVerdict } from '@gfp/core';
import type { EvalProviderConfig, ProviderOverrides, SupportedProvider } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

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

const VERDICT_STYLES: Record<CompareVerdict, { className: string; label: string }> = {
  BETTER: {
    className: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
    label: 'BETTER',
  },
  WORSE: {
    className: 'bg-rose-500/10 border-rose-500/20 text-rose-300',
    label: 'WORSE',
  },
  UNRELIABLE: {
    className: 'bg-amber-500/10 border-amber-500/20 text-amber-300',
    label: 'UNRELIABLE',
  },
  CANT_TELL: {
    className: 'bg-zinc-500/10 border-zinc-700 text-zinc-200',
    label: "CAN'T TELL",
  },
};

export function VerdictBadge({ verdict }: { verdict: CompareVerdict }) {
  const style = VERDICT_STYLES[verdict];
  return (
    <Badge
      variant="outline"
      className={`h-auto rounded-md px-2.5 py-0.5 text-xs font-semibold ${style.className}`}
    >
      {style.label}
    </Badge>
  );
}

export function HeldOutWarningBanner({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <Alert className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200">
      <AlertTriangle className="w-5 h-5 text-amber-300" strokeWidth={1.5} />
      <AlertTitle className="type-small font-semibold text-amber-200">
        Held-out set evaluated {count} times — overfitting risk
      </AlertTitle>
      <AlertDescription className="type-small text-amber-300/90 mt-1">
        Running the held-out split more than once leaks test-set feedback into tuning. Keep routine
        iterations on the dev split and reserve held-out for final confirmation.
      </AlertDescription>
    </Alert>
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
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
      <span>
        Tokens in:{' '}
        <span className="type-number text-xs text-zinc-200 font-medium">
          {formatTokensCount(tokensIn)}
        </span>
      </span>
      <span>
        Tokens out:{' '}
        <span className="type-number text-xs text-zinc-200 font-medium">
          {formatTokensCount(tokensOut)}
        </span>
      </span>
      <span>
        Duration:{' '}
        <span className="type-number text-xs text-zinc-200 font-medium">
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
    <div className="border-t border-white/10 pt-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 min-h-11 px-3 -ml-1 rounded-lg type-label text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border border-transparent hover:border-white/10 tab-interactive"
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span className="type-label text-zinc-300 truncate">
          {judgeOnly ? (
            <>
              Judge: <code className="font-mono text-xs">{`${activeJudgeProvider}/${activeJudgeModel}`}</code>
            </>
          ) : (
            <>
              Execution: <code className="font-mono text-xs">{`${activeExecProvider}/${activeExecModel}`}</code> · Judge:{' '}
              <code className="font-mono text-xs">{`${activeJudgeProvider}/${activeJudgeModel}`}</code>
            </>
          )}
        </span>
        {open ? (
          <ChevronDown className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        ) : (
          <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        )}
      </button>

      {open && (
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-white/10">
          {!judgeOnly && (
            <div className="space-y-3">
              <div className="type-label text-zinc-200 font-semibold">Execution model override</div>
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
                    className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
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
                    className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                  />
                </label>
              </div>
            </div>
          )}

          <div className="space-y-3">
            <div className="type-label text-zinc-200 font-semibold">Judge model override</div>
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
                  className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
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
                  className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
