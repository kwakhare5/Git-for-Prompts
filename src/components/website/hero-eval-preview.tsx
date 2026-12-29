'use client';

import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  GitBranch,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { BisectStep, Version } from '@gfp/core';
import {
  AttemptStackBar,
  BisectStepRail,
  BootstrapForestPlot,
  KappaGauge,
} from '@/components/domain/evals/eval-charts';

type PreviewTab = 'overview' | 'compare' | 'judge' | 'bisect';

const TABS: Array<{ id: PreviewTab; label: string; badge: string; aria: string }> = [
  {
    id: 'overview',
    label: 'Overview',
    badge: 'Recorded study',
    aria: 'Studio preview showing recorded Grocer router test results with zero contradictions',
  },
  {
    id: 'compare',
    label: 'Compare',
    badge: 'Example output',
    aria: "Example Compare preview showing a range that crosses zero and returns Can't tell",
  },
  {
    id: 'judge',
    label: 'Judge check',
    badge: 'Example output',
    aria: 'Example Judge check preview comparing human pass/fail labels against the AI grader',
  },
  {
    id: 'bisect',
    label: 'Bisect',
    badge: 'Example output',
    aria: 'Example Bisect preview pinpointing version 5 as the edit that lowered pass rate',
  },
];

const OVERVIEW_KPIS = [
  {
    label: 'Pass rate',
    value: '97.2%',
    sub: '35 / 36 cases',
    tone: 'text-emerald-300',
    icon: CheckCircle2,
    iconTone: 'text-emerald-400',
  },
  {
    label: 'Unsafe actions',
    value: '0',
    sub: 'All blocked',
    tone: 'text-emerald-300',
    icon: ShieldCheck,
    iconTone: 'text-orange-400',
  },
  {
    label: 'Versions',
    value: '12',
    sub: 'v01 to v12',
    tone: 'text-yellow-300',
    icon: GitBranch,
    iconTone: 'text-yellow-300',
  },
  {
    label: 'API errors',
    value: '0',
    sub: 'Dec 25 run',
    tone: 'text-zinc-100',
    icon: Activity,
    iconTone: 'text-purple-300',
  },
] as const;

const RECORDED_RUNS = [
  {
    label: 'Dec 25, 2026 · Latest run',
    note: 'Full 36-case check · 0 unsafe actions',
    passed: 35,
    failed: 1,
    errors: 0,
    count: '35/36',
    errorText: '0 API errors',
    verdict: '97.2% pass',
    verdictClass: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
  },
  {
    label: 'Dec 24, 2026 · Rate-limited run',
    note: 'Stopped by daily API limit',
    passed: 7,
    failed: 0,
    errors: 29,
    count: '7/36',
    errorText: '29 API errors',
    verdict: 'Unreliable',
    verdictClass: 'bg-orange-500/10 border-orange-500/25 text-orange-300',
  },
] as const;

function makeExampleVersion(id: string, versionNumber: number): Version {
  return {
    id,
    promptId: 'example-prompt',
    versionNumber,
    bundle: {
      systemPrompt: '',
      userTemplate: '{{input}}',
      modelConfig: { provider: 'groq', model: 'example', temperature: 0 },
    },
    commitMessage: null,
    createdBy: 'example',
    createdAt: '2026-12-25T00:00:00.000Z',
  };
}

export const EXAMPLE_BISECT_STEPS: BisectStep[] = [
  {
    versionA: makeExampleVersion('ex-v1', 1),
    versionB: makeExampleVersion('ex-v4', 4),
    result: {
      versionAId: 'ex-v1',
      versionBId: 'ex-v4',
      split: 'dev',
      runsPerCase: 5,
      verdict: 'CANT_TELL',
      gapPoints: 0,
      ciLow: -6,
      ciHigh: 6,
      passRateA: 0.9,
      passRateB: 0.9,
      pairedCases: 10,
      totalCases: 10,
      insufficientCoverage: false,
      errorRateA: 0,
      errorRateB: 0,
      errorCountA: 0,
      errorCountB: 0,
      totalAttemptsA: 50,
      totalAttemptsB: 50,
      totalTokensIn: null,
      totalTokensOut: null,
      tokensInPartial: false,
      tokensOutPartial: false,
      totalDurationMs: null,
      weakJudgeWarning: false,
      perCase: [],
    },
  },
  {
    versionA: makeExampleVersion('ex-v4', 4),
    versionB: makeExampleVersion('ex-v5', 5),
    result: {
      versionAId: 'ex-v4',
      versionBId: 'ex-v5',
      split: 'dev',
      runsPerCase: 5,
      verdict: 'WORSE',
      gapPoints: -50,
      ciLow: -70,
      ciHigh: -30,
      passRateA: 0.9,
      passRateB: 0.4,
      pairedCases: 10,
      totalCases: 10,
      insufficientCoverage: false,
      errorRateA: 0,
      errorRateB: 0,
      errorCountA: 0,
      errorCountB: 0,
      totalAttemptsA: 50,
      totalAttemptsB: 50,
      totalTokensIn: null,
      totalTokensOut: null,
      tokensInPartial: false,
      tokensOutPartial: false,
      totalDurationMs: null,
      weakJudgeWarning: false,
      perCase: [],
    },
  },
];

export function HeroEvalPreview() {
  const [activeTab, setActiveTab] = useState<PreviewTab>('overview');
  const current = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];

  return (
    <div className="space-y-4 min-w-0">
      <div
        role="tablist"
        aria-label="Preview views"
        className="flex flex-wrap items-center justify-center gap-2"
      >
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-11 md:min-h-9 px-4 rounded-lg border text-sm font-medium transition-colors tab-interactive ${
                isActive
                  ? 'bg-primary border-blue-400/40 text-white'
                  : 'bg-bg-card border-white/10 text-zinc-400 hover:text-zinc-100 hover:border-white/20'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        inert
        role="img"
        aria-label={current.aria}
        className="rounded-2xl border border-white/10 bg-bg-card overflow-hidden select-none shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85)]"
      >
        <div className="px-5 py-3.5 bg-bg-panel border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="type-small font-semibold text-zinc-100 truncate">
              grocer-router
            </span>
            <span className="text-zinc-600" aria-hidden="true">
              /
            </span>
            <span className="type-small text-zinc-400">{current.label}</span>
          </div>

          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-medium ${
              activeTab === 'overview'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-zinc-500/10 border-white/15 text-zinc-300'
            }`}
          >
            {current.badge}
          </span>
        </div>

        <div className="p-5 sm:p-6 min-w-0">
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {OVERVIEW_KPIS.map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-white/10 bg-bg-page p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="type-label text-zinc-400">{kpi.label}</span>
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${kpi.iconTone}`} strokeWidth={1.5} />
                      </div>
                      <div className={`type-number text-2xl ${kpi.tone}`}>{kpi.value}</div>
                      <div className="type-label text-zinc-400">{kpi.sub}</div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-white/10 bg-bg-page overflow-hidden">
                <div className="px-4 py-2.5 bg-bg-panel border-b border-white/10 flex items-center justify-between gap-2 type-label text-zinc-400">
                  <span>Recorded runs</span>
                  <span>Same 36 cases</span>
                </div>
                <div className="divide-y divide-white/10">
                  {RECORDED_RUNS.map((run) => (
                    <div
                      key={run.label}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="type-small font-semibold text-zinc-100">
                          {run.label}
                        </div>
                        <div className="type-label text-zinc-400">{run.note}</div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <AttemptStackBar
                          passed={run.passed}
                          failed={run.failed}
                          errors={run.errors}
                          height={8}
                          className="w-16 shrink-0"
                        />
                        <div className="leading-tight min-w-[76px]">
                          <div className="type-number text-xs text-zinc-200">{run.count}</div>
                          <div className="type-label text-xs text-zinc-400">{run.errorText}</div>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold whitespace-nowrap ${run.verdictClass}`}
                        >
                          {run.verdict}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-zinc-100 font-semibold type-small">
                    <Scale className="w-4 h-4 text-blue-300" strokeWidth={1.5} />
                    <span>v11 vs v12</span>
                  </div>
                  <p className="type-small text-zinc-400">
                    When the range crosses zero, we say Can&apos;t tell instead of guessing.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border border-white/15 bg-zinc-500/10 text-zinc-200 text-xs font-semibold whitespace-nowrap">
                  Can&apos;t tell
                </span>
              </div>

              <div className="rounded-xl border border-white/10 bg-bg-page p-5">
                <BootstrapForestPlot
                  gapPoints={-2}
                  ciLow={-9}
                  ciHigh={5}
                  verdict="CANT_TELL"
                />
              </div>
            </div>
          )}

          {activeTab === 'judge' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-zinc-100 font-semibold type-small">
                  <Sparkles className="w-4 h-4 text-emerald-300" strokeWidth={1.5} />
                  <span>Check the AI grader</span>
                </div>
                <p className="type-small text-zinc-400">
                  Label outputs yourself, then check how often the AI grader agrees with you.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-bg-page p-5 space-y-4">
                <KappaGauge kappa={0.82} band="very_good" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                  <div className="rounded-lg border border-white/10 bg-bg-panel p-3">
                    <div className="type-label text-zinc-400">Matches your labels</div>
                    <div className="type-number text-xl text-emerald-300 mt-0.5">91%</div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-bg-panel p-3">
                    <div className="type-label text-zinc-400">Flips when order swaps</div>
                    <div className="type-number text-xl text-zinc-100 mt-0.5">5%</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bisect' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-zinc-100 font-semibold type-small">
                  <Search className="w-4 h-4 text-red-300" strokeWidth={1.5} />
                  <span>Find what broke</span>
                </div>
                <p className="type-small text-zinc-400">
                  Step through saved versions to catch the exact edit where pass rate dropped.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-bg-page p-5">
                <BisectStepRail steps={EXAMPLE_BISECT_STEPS} culpritVersionNumber={5} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
