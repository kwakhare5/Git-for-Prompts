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
    bundle: {
      systemPrompt: null,
      userTemplate: '{{input}}',
      modelConfig: {
        provider: 'groq',
        model: 'openai/gpt-oss-120b',
        temperature: 0.2,
      },
      responseFormat: { type: 'json_object' },
    },
    commitMessage: null,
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
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setPulseTick((prev) => (prev + 1) % 2);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">
      <article className="lg:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <h3 className="type-h3 text-zinc-100 text-lg">Versions and clear diffs</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Save your prompt and model settings together. See every word that changed.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <pre className="bg-bg-panel border border-white/10 rounded-xl p-4 font-mono text-xs leading-relaxed text-zinc-300 overflow-x-auto">
            <code>
              <span className="block text-zinc-400 mb-1.5">
                grocer-router · system prompt (v8 -&gt; v9)
              </span>
              <span
                className={`block px-2 py-1 rounded transition-colors duration-500 ${
                  pulseTick === 0
                    ? 'bg-rose-500/20 text-rose-100'
                    : 'bg-rose-500/10 text-rose-200/80'
                }`}
              >
                - Repeating a past order or the customer&apos;s usual list (&apos;same as last
                time&apos;, &apos;my regular items&apos;) is reorder, never add_items.
              </span>
              <span
                className={`block px-2 py-1 rounded mt-1 transition-colors duration-500 ${
                  pulseTick === 1
                    ? 'bg-rose-500/20 text-rose-100'
                    : 'bg-rose-500/10 text-rose-200/80'
                }`}
              >
                -{' '}
                {
                  'Customer: same as last time -> {"capability":"reorder","confidence":0.95,"items":[],"order_ref":"last"}'
                }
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
              <div className="type-small font-semibold text-zinc-100 mt-0.5 break-words">
                openai/gpt-oss-120b
              </div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Temperature</div>
              <div className="type-number text-sm text-zinc-100 mt-0.5">0.2</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Format</div>
              <div className="type-small font-semibold text-purple-300 mt-0.5">
                <code>json_object</code>
              </div>
            </div>
          </div>
        </div>
      </article>

      <article className="lg:col-span-2 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Run every test multiple times</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Catch flaky answers and keep half your tests aside for a final check.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <p className="type-label text-zinc-400">Grocer v9 · initial dev run</p>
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

          <div className="rounded-xl bg-bg-panel border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between type-label">
              <span className="text-blue-200 font-semibold">Dev (20)</span>
              <span className="text-yellow-300 font-semibold">Held-out (20)</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 h-2.5 rounded-lg overflow-hidden">
              <div className="bg-primary rounded-l-md" />
              <div className="bg-yellow-400/75 rounded-r-md animate-split-shimmer" />
            </div>
          </div>
        </div>
      </article>

      <article className="lg:col-span-3 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-md">
            <h3 className="type-h3 text-zinc-100 text-lg">Honest side-by-side compare</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              If the gap isn&apos;t clear, it says CAN&apos;T TELL instead of guessing.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-3">
            <BootstrapForestPlot gapPoints={-5} ciLow={-15} ciHigh={0} verdict="CANT_TELL" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 type-label text-zinc-400">
              <span>Grocer v8 to v9 · 20 paired dev cases</span>
              <span className="text-zinc-200 type-number">95% CI -15.0..0.0</span>
            </div>
          </div>
        </div>
      </article>

      <article className="lg:col-span-3 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-md">
            <h3 className="type-h3 text-zinc-100 text-lg">Check if the AI grader agrees</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Grade a few answers yourself and see how often the AI grader matches you.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-bg-panel border border-white/10 rounded-xl p-4">
            <p className="type-label text-zinc-400 mb-2">Grocer v9 · 20 blind-labelled outputs</p>
            <KappaGauge kappa={1} band="very_good" weakColor="#ef4444" />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Agreement</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">100.0%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Swap flip</div>
              <div className="type-number text-lg text-emerald-300 mt-0.5">0.0%</div>
            </div>
            <div className="rounded-lg bg-bg-panel border border-white/10 p-3">
              <div className="type-label text-zinc-400">Labelled</div>
              <div className="type-number text-lg text-zinc-100 mt-0.5">20</div>
            </div>
          </div>
        </div>
      </article>

      <article className="lg:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <h3 className="type-h3 text-zinc-100 text-lg">Find the version that broke it</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Spot the exact edit that hurt pass rate without guessing.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <BisectStepRail steps={BISECT_PREVIEW_STEPS} />
          <div className="rounded-xl border border-white/10 bg-bg-panel px-4 py-2.5 type-label text-zinc-300">
            Stopped cleanly at v8 to v9 (CAN&apos;T TELL, -5.0 pts) before guessing a bad edit.
          </div>
        </div>
      </article>

      <article className="lg:col-span-2 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-7 lg:p-8 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Tokens and speed per run</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Tracks tokens and time for every run, compare, and grader check.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl bg-bg-panel border border-white/10 p-3 space-y-1">
            <div className="flex items-center justify-between type-label">
              <span className="text-zinc-200 font-semibold">Grocer v8 dev</span>
              <span className="type-number text-emerald-300">93.41s</span>
            </div>
            <div className="type-number text-xs text-zinc-400">131,998 in / 17,982 out</div>
          </div>

          <div className="rounded-xl bg-bg-panel border border-white/10 p-3 space-y-1">
            <div className="flex items-center justify-between type-label">
              <span className="text-zinc-200 font-semibold">Grocer v9 dev</span>
              <span className="type-number text-zinc-200">264.52s</span>
            </div>
            <div className="type-number text-xs text-zinc-400">106,998 in / 16,798 out</div>
          </div>

          <div className="rounded-lg bg-bg-panel border border-white/10 px-3 py-2 flex items-center justify-between type-label text-zinc-400">
            <span>40 cases · 10 versions</span>
            <span className="type-number text-zinc-200">N = 3</span>
          </div>
        </div>
      </article>
    </div>
  );
}
