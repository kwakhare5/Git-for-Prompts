'use client';

import { useState } from 'react';
import type { CompareVerdict } from '@gfp/core';
import {
  AttemptStackBar,
  BootstrapForestPlot,
} from '@/components/domain/evals/eval-charts';
import { VerdictBadge } from '@/components/domain/evals/eval-ui';
import { cn } from '@/lib/utils';

type ScenarioId = 'lucky' | 'real-fix' | 'broken-judge';
type EvalMode = 'bootstrap' | 'naive';

interface AttemptSplit {
  label: string;
  passed: number;
  failed: number;
  errors: number;
  note: string;
}

interface ModeSnapshot {
  verdictBadgeLabel?: string;
  verdict?: CompareVerdict;
  headlineMetric: string;
  subMetric: string;
  explanation: string;
  versionA: AttemptSplit;
  versionB: AttemptSplit;
  forestPlot: {
    gapPoints: number;
    ciLow: number;
    ciHigh: number;
    verdict: CompareVerdict;
  } | null;
}

interface ScenarioConfig {
  id: ScenarioId;
  tabLabel: string;
  contextLabel: string;
  modes: Record<EvalMode, ModeSnapshot>;
}

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'lucky',
    tabLabel: 'Lucky coin flip',
    contextLabel: 'Grocer order parser · 20 dev cases · v4 vs v5',
    modes: {
      naive: {
        verdictBadgeLabel: 'Single run · no CI',
        headlineMetric: '+20 pts',
        subMetric: '60% → 80% on 1 run (looks like a win)',
        explanation:
          'Running each case once caught a lucky streak. Single-shot testing has no confidence interval, so random noise looks like a real improvement.',
        versionA: {
          label: 'v4 (baseline)',
          passed: 12,
          failed: 8,
          errors: 0,
          note: '12 pass · 8 fail (60%)',
        },
        versionB: {
          label: 'v5 (edited)',
          passed: 16,
          failed: 4,
          errors: 0,
          note: '16 pass · 4 fail (80%)',
        },
        forestPlot: null,
      },
      bootstrap: {
        verdict: 'CANT_TELL',
        headlineMetric: '+2 pts',
        subMetric: '95% CI [-11, +15] · 2,000 paired bootstrap resamples',
        explanation:
          'Across 5 repeats per case (100 attempts each), the 95% confidence interval crosses zero. The single-run +20 pts spike was luck, not proof.',
        versionA: {
          label: 'v4 (baseline)',
          passed: 74,
          failed: 26,
          errors: 0,
          note: '74 pass · 26 fail (74%)',
        },
        versionB: {
          label: 'v5 (edited)',
          passed: 76,
          failed: 24,
          errors: 0,
          note: '76 pass · 24 fail (76%)',
        },
        forestPlot: {
          gapPoints: 2,
          ciLow: -11,
          ciHigh: 15,
          verdict: 'CANT_TELL',
        },
      },
    },
  },
  {
    id: 'real-fix',
    tabLabel: 'Real fix',
    contextLabel: 'Grocer order parser · 20 dev cases · v6 vs v7',
    modes: {
      naive: {
        verdictBadgeLabel: 'Single run · no CI',
        headlineMetric: '+20 pts',
        subMetric: '65% → 85% on 1 run (indistinguishable from luck)',
        explanation:
          'In 1-run mode this looks identical to the lucky coin flip (+20 pts). Without repeats and a confidence interval, you cannot separate signal from noise.',
        versionA: {
          label: 'v6 (baseline)',
          passed: 13,
          failed: 7,
          errors: 0,
          note: '13 pass · 7 fail (65%)',
        },
        versionB: {
          label: 'v7 (unit fix)',
          passed: 17,
          failed: 3,
          errors: 0,
          note: '17 pass · 3 fail (85%)',
        },
        forestPlot: null,
      },
      bootstrap: {
        verdict: 'BETTER',
        headlineMetric: '+18 pts',
        subMetric: '95% CI [+6, +29] · entire range stays above 0',
        explanation:
          'Over 5 repeats per case, the full 95% bootstrap interval clears zero (+6 to +29 pts). You know the edit helped and roughly by how much.',
        versionA: {
          label: 'v6 (baseline)',
          passed: 64,
          failed: 36,
          errors: 0,
          note: '64 pass · 36 fail (64%)',
        },
        versionB: {
          label: 'v7 (unit fix)',
          passed: 82,
          failed: 18,
          errors: 0,
          note: '82 pass · 18 fail (82%)',
        },
        forestPlot: {
          gapPoints: 18,
          ciLow: 6,
          ciHigh: 29,
          verdict: 'BETTER',
        },
      },
    },
  },
  {
    id: 'broken-judge',
    tabLabel: 'Broken judge',
    contextLabel: 'Open-World Triage · 5 cases × 5 repeats (25 attempts) · v7 vs v8',
    modes: {
      naive: {
        verdictBadgeLabel: 'Errors hidden as failures',
        headlineMetric: '-24 pts',
        subMetric: '80% → 56% when malformed judge JSON counts as fail',
        explanation:
          'Naive runners treat unreadable judge JSON or rate-limit errors as prompt failures, turning a flaky judge into a false -24 pts regression.',
        versionA: {
          label: 'v7 (baseline)',
          passed: 20,
          failed: 5,
          errors: 0,
          note: '20 pass · 5 fail (80%)',
        },
        versionB: {
          label: 'v8 (judge errors coerced)',
          passed: 14,
          failed: 11,
          errors: 0,
          note: '14 pass · 11 fail (3 judge crashes hidden)',
        },
        forestPlot: null,
      },
      bootstrap: {
        verdict: 'UNRELIABLE',
        headlineMetric: '3 of 25 errored',
        subMetric: '12% error rate exceeds 10% cutoff — verdict refused',
        explanation:
          'Judge errors stay isolated from pass rates. Because >10% of attempts errored on v8 (3 of 25), compare refuses to emit a BETTER or WORSE verdict.',
        versionA: {
          label: 'v7 (baseline)',
          passed: 20,
          failed: 5,
          errors: 0,
          note: '20 pass · 5 fail · 0 errors',
        },
        versionB: {
          label: 'v8 (candidate)',
          passed: 18,
          failed: 4,
          errors: 3,
          note: '18 pass · 4 fail · 3 of 25 errored (12%)',
        },
        forestPlot: {
          gapPoints: 2,
          ciLow: -14,
          ciHigh: 19,
          verdict: 'UNRELIABLE',
        },
      },
    },
  },
];

export function LuckVsProofSimulator() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('lucky');
  const [mode, setMode] = useState<EvalMode>('bootstrap');

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];
  const snapshot = scenario.modes[mode];

  return (
    <section
      aria-label="Interactive Luck vs. Proof comparison simulator"
      className="panel p-5 sm:p-6 min-w-0"
    >
      {/* Header & scenario tabs */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="type-h3 text-zinc-100">Luck vs. Proof</h2>
            <p className="type-label text-zinc-400 mt-0.5">{scenario.contextLabel}</p>
          </div>
          <span className="type-label text-zinc-400">
            Illustrative trace
          </span>
        </div>

        {/* Scenario switcher */}
        <div
          role="group"
          aria-label="Select evaluation scenario"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          {SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setScenarioId(item.id)}
                className={cn(
                  'min-h-11 px-3 py-2 rounded-lg border text-left type-label tab-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50',
                  active
                    ? 'bg-zinc-100 text-[#09090b] border-zinc-100 font-semibold'
                    : 'bg-transparent text-zinc-300 border-white/10 hover:border-white/20 hover:text-zinc-100'
                )}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>

        {/* Mode toggle: 1 Run (naive) vs 5 Repeats + 95% Bootstrap */}
        <div
          role="group"
          aria-label="Select evaluation method"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1"
        >
          <button
            type="button"
            aria-pressed={mode === 'naive'}
            onClick={() => setMode('naive')}
            className={cn(
              'min-h-11 px-3 py-2 rounded-lg border type-label tab-interactive text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50',
              mode === 'naive'
                ? 'bg-blue-600/20 border-blue-500/60 text-zinc-100 font-semibold'
                : 'bg-transparent border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            )}
          >
            1 Run (naive)
          </button>
          <button
            type="button"
            aria-pressed={mode === 'bootstrap'}
            onClick={() => setMode('bootstrap')}
            className={cn(
              'min-h-11 px-3 py-2 rounded-lg border type-label tab-interactive text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50',
              mode === 'bootstrap'
                ? 'bg-blue-600/20 border-blue-500/60 text-zinc-100 font-semibold'
                : 'bg-transparent border-white/10 text-zinc-400 hover:border-white/20 hover:text-zinc-200'
            )}
          >
            5 Repeats + 95% Bootstrap
          </button>
        </div>
      </div>

      {/* Verdict & Bootstrap Forest Plot */}
      <div className="mt-5 pt-5 border-t border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-3 min-w-0">
            <span className="type-number text-2xl sm:text-3xl text-zinc-100">
              {snapshot.headlineMetric}
            </span>
            <span className="type-label text-zinc-400 tabular-nums">
              {snapshot.subMetric}
            </span>
          </div>

          {snapshot.verdict ? (
            <VerdictBadge verdict={snapshot.verdict} />
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-zinc-500/10 border-zinc-700 text-zinc-300 type-label font-medium">
              {snapshot.verdictBadgeLabel}
            </span>
          )}
        </div>

        {snapshot.forestPlot ? (
          <BootstrapForestPlot
            gapPoints={snapshot.forestPlot.gapPoints}
            ciLow={snapshot.forestPlot.ciLow}
            ciHigh={snapshot.forestPlot.ciHigh}
            verdict={snapshot.forestPlot.verdict}
          />
        ) : (
          <div className="py-3 px-3.5 rounded-lg border border-dashed border-white/15 bg-bg-panel/60 space-y-1">
            <p className="type-label text-zinc-300">
              No confidence interval computed
            </p>
            <p className="type-small text-zinc-400">
              Switch to <span className="text-zinc-200 font-medium">5 Repeats + 95% Bootstrap</span> to measure run-to-run variance and judge errors.
            </p>
          </div>
        )}

        <p className="type-small text-zinc-400 leading-relaxed">
          {snapshot.explanation}
        </p>
      </div>

      {/* Attempt breakdown bars */}
      <div className="mt-5 pt-5 border-t border-white/10 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="type-label text-zinc-300 font-medium">
            Attempt breakdown
          </span>
          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Pass
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" aria-hidden="true" />
              Fail
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
              Error
            </span>
          </div>
        </div>

        {[snapshot.versionA, snapshot.versionB].map((ver) => (
          <div key={ver.label} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="type-label text-zinc-200">{ver.label}</span>
              <span className="type-label text-zinc-400 tabular-nums">
                {ver.note}
              </span>
            </div>
            <AttemptStackBar
              passed={ver.passed}
              failed={ver.failed}
              errors={ver.errors}
              height={10}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
