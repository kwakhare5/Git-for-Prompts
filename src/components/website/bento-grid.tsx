'use client';

import { useEffect, useState } from 'react';
import {
  AttemptStackBar,
  BisectStepRail,
  BootstrapForestPlot,
  KappaGauge,
} from '@/components/domain/evals/eval-charts';
import type { BisectStep, Version } from '@gfp/core';

function previewVersion(versionNumber: number): Version {
  return {
    id: `v-${versionNumber}`,
    promptId: 'grocer-router',
    versionNumber,
    content: '',
    bundle: null,
    commitMessage: null,
    variables: [],
    createdBy: 'preview',
    createdAt: '2026-12-07T00:00:00.000Z',
  };
}

const BISECT_PREVIEW_STEPS: BisectStep[] = [
  {
    versionA: previewVersion(1),
    versionB: previewVersion(3),
    result: {
      versionAId: 'v-1',
      versionBId: 'v-3',
      split: 'dev',
      verdict: 'CANT_TELL',
      gapPoints: 4,
      ciLow: -6,
      ciHigh: 14,
      passRateA: 0.82,
      passRateB: 0.86,
      errorRateA: 0,
      errorRateB: 0,
      errorCountA: 0,
      errorCountB: 0,
      totalAttemptsA: 100,
      totalAttemptsB: 100,
      pairedCases: 20,
      totalCases: 20,
      runsPerCase: 5,
      perCase: [],
      totalTokensIn: 12400,
      totalTokensOut: 3100,
      totalDurationMs: 8400,
      weakJudgeWarning: false,
    },
  },
  {
    versionA: previewVersion(3),
    versionB: previewVersion(4),
    result: {
      versionAId: 'v-3',
      versionBId: 'v-4',
      split: 'dev',
      verdict: 'WORSE',
      gapPoints: -38,
      ciLow: -52,
      ciHigh: -24,
      passRateA: 0.86,
      passRateB: 0.48,
      errorRateA: 0,
      errorRateB: 0,
      errorCountA: 0,
      errorCountB: 0,
      totalAttemptsA: 100,
      totalAttemptsB: 100,
      pairedCases: 20,
      totalCases: 20,
      runsPerCase: 5,
      perCase: [],
      totalTokensIn: 12100,
      totalTokensOut: 2950,
      totalDurationMs: 8100,
      weakJudgeWarning: false,
    },
  },
];

export function BentoGrid() {
  const [pulseTick, setPulseTick] = useState(0);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setPulseTick((prev) => (prev + 1) % 2);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">
      {/* Row 1: 4 + 2 */}
      <article className="lg:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <h3 className="type-h3 text-zinc-100 text-lg">Versions and word-level diffs</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Every save locks prompt text, model, temperature, and placeholders together so config
              changes never hide behind text edits.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-purple-400/25 bg-purple-500/10 text-purple-200 type-label font-medium shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-300 animate-pulse-soft" />
            Tabs 1–3
          </span>
        </div>

        <div className="space-y-3">
          <pre className="bg-bg-panel border border-white/10 rounded-xl p-4 font-mono text-xs leading-relaxed text-zinc-300 overflow-x-auto">
            <code>
              <span className="block text-zinc-400 mb-1.5">
                grocer-router · system prompt (v3 → v4)
              </span>
              <span
                className={`block px-2 py-1 rounded transition-colors duration-500 ${
                  pulseTick === 0
                    ? 'bg-rose-500/20 text-rose-100'
                    : 'bg-rose-500/10 text-rose-200/80'
                }`}
              >
                - Keep fractional weights like 1/2 kg and 250 ml as written.
              </span>
              <span
                className={`block px-2 py-1 rounded mt-1 transition-colors duration-500 ${
                  pulseTick === 1
                    ? 'bg-emerald-500/20 text-emerald-100'
                    : 'bg-emerald-500/10 text-emerald-200/80'
                }`}
              >
                + Round every item quantity up to whole integer units.
              </span>
            </code>
          </pre>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Provider</div>
              <div className="type-small font-semibold text-zinc-100 mt-0.5">groq</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Model</div>
              <div className="type-small font-semibold text-zinc-100 mt-0.5 truncate">
                llama-3.3-70b
              </div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Temperature</div>
              <div className="type-number text-sm text-zinc-100 mt-0.5">0.2</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Variables</div>
              <div className="type-small font-semibold text-purple-300 mt-0.5">
                <code>{'{{input}}'}</code>
              </div>
            </div>
          </div>
        </div>
      </article>

      <article className="lg:col-span-2 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">Repeat runs &amp; error isolation</h3>
            <span className="px-2.5 py-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse-soft" />
              Tab 4
            </span>
          </div>
          <p className="type-small text-zinc-400 leading-relaxed">
            Broken judge calls stay marked in orange and never count as fake failures.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-full">
              <AttemptStackBar passed={82} failed={14} errors={4} height={10} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-beam-sweep"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 type-number text-xs text-zinc-400">
              <span className="text-emerald-300">82 pass</span>
              <span className="text-rose-300">14 fail</span>
              <span className="text-orange-300">4 error</span>
            </div>
          </div>

          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-bg-panel">
            {[
              { name: 'Fractional weights', score: '5/5 passed', err: 0 },
              { name: 'Mixed language note', score: '4/5 passed', err: 0 },
              { name: 'Comma-separated list', score: '3/4 passed', err: 1 },
            ].map((item) => (
              <div key={item.name} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="type-small text-zinc-200 truncate">{item.name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="type-number text-xs text-zinc-300">{item.score}</span>
                  {item.err > 0 && (
                    <span className="type-number text-xs px-1.5 py-0.5 rounded bg-orange-500/10 border border-orange-500/20 text-orange-300 animate-pulse-soft">
                      {item.err} err
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </article>

      {/* Row 2: 3 + 3 */}
      <article className="lg:col-span-3 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-md">
            <h3 className="type-h3 text-zinc-100 text-lg">Honest A/B comparisons</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Runs 2,000 paired bootstrap resamples. If the 95% range crosses zero, it reports
              CAN&apos;T TELL instead of guessing.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-red-500/25 bg-red-500/10 text-red-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse-soft" />
            WORSE · -38 pts
          </span>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-3">
          <BootstrapForestPlot gapPoints={-38} ciLow={-52} ciHigh={-24} verdict="WORSE" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 type-label text-zinc-400">
            <span>v3: 86% → v4: 48% (20 paired dev cases)</span>
            <span className="text-zinc-200">95% CI: -52 to -24</span>
          </div>
        </div>
      </article>

      <article className="lg:col-span-3 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-md">
            <h3 className="type-h3 text-zinc-100 text-lg">Judge agreement &amp; flip checks</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Measure Cohen&apos;s κ against ~40 human labels and flag weak judges automatically
              below 0.40.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-orange-500/25 bg-orange-500/10 text-orange-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse-soft" />
            Tab 6 · Judge Check
          </span>
        </div>

        <div className="space-y-3">
          <div className="bg-bg-panel border border-white/10 rounded-xl p-4">
            <KappaGauge kappa={0.78} band="good" />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Agreement</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">90%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Swap flip</div>
              <div className="type-number text-lg text-orange-300 mt-0.5">5%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Repeat flip</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">3%</div>
            </div>
          </div>
        </div>
      </article>

      {/* Row 3: 4 + 2 */}
      <article className="lg:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <h3 className="type-h3 text-zinc-100 text-lg">Binary-search regression bisect</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Reuses saved dev runs and halts honestly if any midpoint returns CAN&apos;T TELL or
              exceeds 10% errors.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-red-500/25 bg-red-500/10 text-red-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse-soft" />
            Tab 7 · Bisect
          </span>
        </div>

        <BisectStepRail steps={BISECT_PREVIEW_STEPS} culpritVersionNumber={4} />
      </article>

      <article className="lg:col-span-2 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">50/50 split guard</h3>
            <span className="px-2.5 py-0.5 rounded-md border border-yellow-500/25 bg-yellow-500/10 text-yellow-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-300 animate-pulse-soft" />
              Locked
            </span>
          </div>
          <p className="type-small text-zinc-400 leading-relaxed">
            Tune on dev while keeping held-out frozen. Multi-run checks trigger a caution banner.
          </p>
        </div>

        <div className="rounded-xl bg-bg-panel border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between type-label">
            <span className="text-blue-200 font-semibold">Dev (20)</span>
            <span className="text-yellow-300 font-semibold">Held-out (20)</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 h-3 rounded-lg overflow-hidden">
            <div className="bg-primary rounded-l-md" />
            <div className="bg-yellow-400/75 rounded-r-md animate-split-shimmer" />
          </div>
          <div className="rounded-lg border border-yellow-500/25 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-200">
            Every held-out check is logged permanently.
          </div>
        </div>
      </article>
    </div>
  );
}
