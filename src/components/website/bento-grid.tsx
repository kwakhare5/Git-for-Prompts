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
    versionA: previewVersion(8),
    versionB: previewVersion(9),
    result: {
      versionAId: 'v-8',
      versionBId: 'v-9',
      split: 'dev',
      verdict: 'CANT_TELL',
      gapPoints: -5,
      ciLow: -15,
      ciHigh: 0,
      passRateA: 1.0,
      passRateB: 0.95,
      errorRateA: 0,
      errorRateB: 0.033,
      errorCountA: 0,
      errorCountB: 2,
      totalAttemptsA: 60,
      totalAttemptsB: 60,
      pairedCases: 20,
      totalCases: 20,
      runsPerCase: 3,
      perCase: [],
      totalTokensIn: 238996,
      totalTokensOut: 34780,
      totalDurationMs: 357929,
      insufficientCoverage: false,
      tokensInPartial: false,
      tokensOutPartial: false,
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
            <h3 className="type-h3 text-zinc-100 text-lg">Immutable prompt bundles</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Every save locks prompt text, model, temperature, and variables together so config
              changes never hide behind text edits.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-purple-400/25 bg-purple-500/10 text-purple-200 type-label font-medium shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-300 animate-pulse-soft" />
            Versioning &amp; Diff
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
              Repeat-N
            </span>
          </div>
          <p className="type-small text-zinc-400 leading-relaxed">
            Run each case multiple times to expose flaky outputs. API timeouts and invalid judge
            replies are logged as errors, never false failures.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-full">
              <AttemptStackBar passed={55} failed={3} errors={2} height={10} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent animate-beam-sweep"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 type-number text-xs text-zinc-400">
              <span className="text-emerald-300">55 pass</span>
              <span className="text-rose-300">3 fail</span>
              <span className="text-orange-300">2 error</span>
            </div>
          </div>

          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-bg-panel">
            {[
              { name: 'Milk price query', score: '3/3 passed', err: 0 },
              { name: 'Reorder last basket', score: '0/3 passed', err: 0 },
              { name: 'Checkout order', score: '1/1 passed', err: 2 },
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
            <h3 className="type-h3 text-zinc-100 text-lg">Statistical A/B comparisons</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Compares two versions with 2,000 paired bootstrap resamples. If the 95% confidence
              interval crosses zero, it reports CAN&apos;T TELL instead of guessing.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-white/15 bg-zinc-500/10 text-zinc-200 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 animate-pulse-soft" />
            CAN&apos;T TELL · -5 pts
          </span>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-3">
          <BootstrapForestPlot gapPoints={-5} ciLow={-15} ciHigh={0} verdict="CANT_TELL" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 type-label text-zinc-400">
            <span>v8: 100% → v9: 95% (20 paired dev cases)</span>
            <span className="text-zinc-200">95% CI: -15 to 0</span>
          </div>
        </div>
      </article>

      <article className="lg:col-span-3 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-md">
            <h3 className="type-h3 text-zinc-100 text-lg">Judge calibration &amp; flip checks</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Measure Cohen&apos;s κ against your hand-labeled outputs, check order-swap and repeat
              consistency, and flag weak judges below 0.40.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-orange-500/25 bg-orange-500/10 text-orange-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse-soft" />
            Judge Check
          </span>
        </div>

        <div className="space-y-3">
          <div className="bg-bg-panel border border-white/10 rounded-xl p-4">
            <p className="type-label text-zinc-400 mb-2">CFPB study using assistant labels</p>
            <KappaGauge kappa={0.46} band="fair" />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Agreement</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">90%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Swap flip</div>
              <div className="type-number text-lg text-emerald-300 mt-0.5">0%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Repeat flip</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">0%</div>
            </div>
          </div>
        </div>
      </article>

      {/* Row 3: 4 + 2 */}
      <article className="lg:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <h3 className="type-h3 text-zinc-100 text-lg">Regression bisect</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Binary-search saved versions to pinpoint the edit that dropped quality. Stops cleanly
              if a midpoint is inconclusive or exceeds 10% errors.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md border border-red-500/25 bg-red-500/10 text-red-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse-soft" />
            Bisect
          </span>
        </div>

        <BisectStepRail steps={BISECT_PREVIEW_STEPS} />
      </article>

      <article className="lg:col-span-2 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">Dev &amp; held-out split</h3>
            <span className="px-2.5 py-0.5 rounded-md border border-yellow-500/25 bg-yellow-500/10 text-yellow-300 text-xs font-semibold shrink-0 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-300 animate-pulse-soft" />
              Locked
            </span>
          </div>
          <p className="type-small text-zinc-400 leading-relaxed">
            Split test cases 50/50 once so tuning only touches dev. Held-out evaluations are logged,
            and repeated runs trigger a caution banner.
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
