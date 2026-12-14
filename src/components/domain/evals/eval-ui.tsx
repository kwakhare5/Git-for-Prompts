'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { getKappaBand, type CompareVerdict, type KappaBand, type TestSplit } from '@gfp/core';
import type { EvalProviderConfig, ProviderOverrides, SupportedProvider } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

export function formatTokensCount(value: number | null | undefined, partial = false): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'unknown';
  return value.toLocaleString() + (partial ? ' (partial)' : '');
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

export const KAPPA_BAND_META: Record<
  KappaBand,
  { label: string; rangeLabel: string; textClass: string; badgeClass: string }
> = {
  very_good: {
    label: 'Very good agreement',
    rangeLabel: 'Very good (> 0.80)',
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  },
  good: {
    label: 'Good agreement',
    rangeLabel: 'Good (0.60–0.80)',
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  },
  fair: {
    label: 'Fair agreement',
    rangeLabel: 'Fair (0.40–0.60)',
    textClass: 'text-orange-300',
    badgeClass: 'bg-orange-500/10 border-orange-500/20 text-orange-300',
  },
  weak: {
    label: 'Weak agreement',
    rangeLabel: 'Weak (< 0.40)',
    textClass: 'text-red-300',
    badgeClass: 'bg-red-500/10 border-red-500/25 text-red-300',
  },
};

export function getKappaDisplayMeta(kappa: number) {
  const band = getKappaBand(kappa);
  return { band, ...KAPPA_BAND_META[band] };
}

const VERDICT_STYLES: Record<CompareVerdict, { className: string; label: string }> = {
  BETTER: {
    className: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
    label: 'BETTER',
  },
  WORSE: {
    className: 'bg-red-500/10 border-red-500/25 text-red-300',
    label: 'WORSE',
  },
  UNRELIABLE: {
    className: 'bg-orange-500/10 border-orange-500/20 text-orange-300',
    label: 'UNRELIABLE',
  },
  CANT_TELL: {
    className: 'bg-zinc-500/10 border-white/15 text-zinc-200',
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

export function SplitToggle({
  label,
  value,
  devCount,
  heldOutCount,
  disabled,
  onChange,
}: {
  label: string;
  value: TestSplit;
  devCount: number;
  heldOutCount: number;
  disabled?: boolean;
  onChange: (next: TestSplit) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="type-label text-zinc-400 block">{label}</span>
      <div className="grid grid-cols-2 bg-bg-panel p-1 rounded-lg border border-white/10">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('dev')}
          className={`min-h-11 md:min-h-7 px-3 rounded-md type-label font-semibold tab-interactive ${
            value === 'dev' ? 'bg-primary text-primary-foreground' : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Dev ({devCount})
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange('held_out')}
          className={`min-h-11 md:min-h-7 px-3 rounded-md type-label font-semibold tab-interactive ${
            value === 'held_out'
              ? 'bg-yellow-500/20 text-yellow-200'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          Held-out ({heldOutCount})
        </button>
      </div>
    </div>
  );
}

export function FreshRunToggle({
  value,
  disabled,
  onChange,
  reuseLabel = 'Reuse saved runs',
  freshLabel = 'Re-run from scratch',
}: {
  value: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  reuseLabel?: string;
  freshLabel?: string;
}) {
  return (
    <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10 w-fit type-label">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(false)}
        className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
          !value ? 'bg-primary text-primary-foreground' : 'text-zinc-400 hover:text-zinc-100'
        }`}
      >
        {reuseLabel}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange(true)}
        className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
          value ? 'bg-yellow-500/20 text-yellow-200' : 'text-zinc-400 hover:text-zinc-100'
        }`}
      >
        {freshLabel}
      </button>
    </div>
  );
}

export function RunsPerCaseInput({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commitDraft(raw: string) {
    const parsed = Number.parseInt(raw, 10);
    const clamped = Number.isFinite(parsed) ? Math.max(1, Math.min(20, parsed)) : value;
    setDraft(null);
    if (clamped !== value) onChange(clamped);
  }

  return (
    <label className="space-y-1.5 block">
      <span className="type-label text-zinc-400 block">Runs per case (N)</span>
      <input
        aria-label="Runs per case"
        type="number"
        min={1}
        max={20}
        value={draft ?? String(value)}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const parsed = Number.parseInt(next, 10);
          if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
            onChange(parsed);
          }
        }}
        onBlur={(e) => commitDraft(e.target.value)}
        className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small font-mono tabular-nums text-zinc-100 focus:outline-none focus:border-blue-500/60"
      />
    </label>
  );
}

export function HeldOutWarningBanner({ count }: { count: number }) {
  if (count <= 1) return null;
  return (
    <Alert className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-yellow-200">
      <AlertTriangle className="w-5 h-5 text-yellow-300" strokeWidth={1.5} />
      <AlertTitle className="type-small font-semibold text-yellow-200">
        Final test set checked {count} times — may overfit
      </AlertTitle>
      <AlertDescription className="type-small text-yellow-300/90 mt-1">
        Checking the held-out split more than once lets test answers guide your edits. Keep tuning
        on the dev split and save held-out for your final check.
      </AlertDescription>
    </Alert>
  );
}

export function CostDurationSummary({
  tokensIn,
  tokensOut,
  durationMs,
  tokensInPartial,
  tokensOutPartial,
}: {
  tokensIn: number | null;
  tokensOut: number | null;
  durationMs: number | null;
  tokensInPartial?: boolean;
  tokensOutPartial?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
      <span>
        Tokens in:{' '}
        <span className="type-number text-xs text-zinc-200 font-medium">
          {formatTokensCount(tokensIn, tokensInPartial)}
        </span>
      </span>
      <span>
        Tokens out:{' '}
        <span className="type-number text-xs text-zinc-200 font-medium">
          {formatTokensCount(tokensOut, tokensOutPartial)}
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

export type EvalRunPlan = {
  models: EvalProviderConfig;
  newCalls: { execution: number; judge: number };
  estimateIsUpperBound?: boolean;
};

export function EvalCallEstimate({ upperBound, plan }: { upperBound: number; plan: EvalRunPlan | null }) {
  if (plan) {
    const { models, newCalls, estimateIsUpperBound } = plan;
    return (
      <div className="space-y-1 type-small text-zinc-400">
        <p>
          {estimateIsUpperBound ? 'At most ' : 'Planned '}{newCalls.execution} execution calls and{' '}
          {newCalls.judge} judge calls before retries.
        </p>
        <p className="break-all">
          Execution model {models.exec.provider}/{models.exec.model}{' | '}
          Judge model {models.judge.provider}/{models.judge.model}
        </p>
      </div>
    );
  }
  if (upperBound <= 0) return null;
  return (
    <p className="type-small text-zinc-400">
      Up to {upperBound} execution calls and {upperBound} judge calls before retries. Saved attempts can reduce this.
    </p>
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

  const execLabel = [value.execProvider, value.execModel].filter(Boolean).join(' / ') || 'Saved settings or default';
  const judgeOverride = [value.judgeProvider, value.judgeModel].filter(Boolean).join(' / ');
  const judgeLabel = judgeOverride || (judgeOnly
    ? `${defaultProviders.judge.provider}/${defaultProviders.judge.model}`
    : 'Configured judge or execution model');

  return (
    <div className="border-t border-white/10 pt-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 max-w-full overflow-hidden min-h-11 md:min-h-8 px-2.5 -ml-1 rounded-lg type-label text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border border-transparent hover:border-white/10 tab-interactive"
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span className="type-label text-zinc-300 truncate min-w-0">
          {judgeOnly ? (
            <>
              Judge: <code className="font-mono text-xs">{judgeLabel}</code>
            </>
          ) : (
            <>
              Execution: <code className="font-mono text-xs">{execLabel}</code> · Judge:{' '}
              <code className="font-mono text-xs">{judgeLabel}</code>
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
                  <div className="relative">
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
                      className="w-full appearance-none min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg pl-3 pr-8 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60 [color-scheme:dark]"
                    >
                      <option value="">Saved settings or default</option>
                      {PROVIDER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" strokeWidth={1.5} />
                  </div>
                </label>
                <label className="space-y-1.5 block">
                  <span className="type-label text-zinc-400 block">Model ID</span>
                  <input
                    type="text"
                    value={value.execModel ?? ''}
                    disabled={disabled}
                    placeholder="Saved model or provider default"
                    onChange={(e) =>
                      onChange({
                        ...value,
                        execModel: e.target.value.trim() ? e.target.value : undefined,
                      })
                    }
                    className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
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
                <div className="relative">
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
                    className="w-full appearance-none min-h-11 bg-bg-panel border border-white/10 rounded-lg pl-3 pr-8 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60 [color-scheme:dark]"
                  >
                    <option value="">Resolve from settings</option>
                    {PROVIDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" strokeWidth={1.5} />
                </div>
              </label>
              <label className="space-y-1.5 block">
                <span className="type-label text-zinc-400 block">Model ID</span>
                <input
                  type="text"
                  value={value.judgeModel ?? ''}
                  disabled={disabled}
                  placeholder="Configured judge or provider default"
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
