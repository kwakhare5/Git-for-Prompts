'use client';

import {
  AttemptStackBar,
  BisectStepRail,
  BootstrapForestPlot,
  KappaGauge,
} from '@/components/domain/evals/eval-charts';
import { EXAMPLE_BISECT_STEPS } from './hero-eval-preview';

function ExampleNote() {
  return <span className="text-xs text-zinc-500 shrink-0">Example</span>;
}

export function BentoGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
      <article className="md:col-span-7 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <h3 className="type-h3 text-zinc-100 text-lg">Versions and diffs</h3>
          <p className="type-small text-zinc-400 leading-relaxed max-w-lg">
            Save prompt text and model settings together. Read every word that changed.
          </p>
        </div>

        <pre className="bg-bg-panel border border-white/10 rounded-xl p-4 font-mono text-xs leading-relaxed text-zinc-300 overflow-x-auto">
          <code>
            <span className="block text-zinc-400 mb-1.5">grocer-router · v11 to v12</span>
            <span className="block px-2 py-1.5 rounded bg-emerald-500/15 text-emerald-200 whitespace-pre-wrap break-words">
              + Never infer quantity from pack sizes or titles (e.g. &quot;500ml&quot;, &quot;1L&quot;, &quot;pack of 4&quot;, &quot;6 eggs&quot;).
            </span>
          </code>
        </pre>
      </article>

      <article className="md:col-span-5 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <h3 className="type-h3 text-zinc-100 text-lg">Repeat tests</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Repeating each case shows flaky answers instead of one lucky pass.
          </p>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-2.5">
          <p className="type-label text-zinc-400">Recorded · Dec 25 run (36 cases)</p>
          <AttemptStackBar passed={35} failed={1} errors={0} height={10} />
          <div className="flex flex-wrap items-center justify-between gap-2 type-number text-xs text-zinc-400">
            <span className="text-emerald-300">35 passed</span>
            <span className="text-rose-300">1 failed</span>
            <span className="text-zinc-400">0 API errors</span>
          </div>
        </div>
      </article>

      <article className="md:col-span-5 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">Judge check</h3>
            <ExampleNote />
          </div>
          <p className="type-small text-zinc-400 leading-relaxed">
            Compare the AI grader against your own labels. Swap text order to spot bias.
          </p>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4">
          <KappaGauge kappa={0.82} band="very_good" />
        </div>
      </article>

      <article className="md:col-span-7 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">Compare</h3>
            <ExampleNote />
          </div>
          <p className="type-small text-zinc-400 leading-relaxed max-w-lg">
            Test two versions on the same cases. When the gap crosses zero, it says Can&apos;t tell.
          </p>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-3">
          <BootstrapForestPlot gapPoints={-2} ciLow={-9} ciHigh={5} verdict="CANT_TELL" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 type-label text-zinc-400">
            <span>Range crosses zero</span>
            <span className="text-zinc-200 font-semibold">Can&apos;t tell</span>
          </div>
        </div>
      </article>

      <article className="md:col-span-8 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="type-h3 text-zinc-100 text-lg">Bisect</h3>
            <ExampleNote />
          </div>
          <p className="type-small text-zinc-400 leading-relaxed max-w-xl">
            Step through saved versions to find the exact edit where pass rate dropped.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-bg-panel p-4 sm:p-5">
          <BisectStepRail steps={EXAMPLE_BISECT_STEPS} culpritVersionNumber={5} />
        </div>
      </article>

      <article className="md:col-span-4 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-1.5">
          <h3 className="type-h3 text-zinc-100 text-lg">API errors kept separate</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Rate limits never count as prompt failures.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl border border-white/10 bg-bg-panel p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 type-label">
              <span className="text-zinc-300">Dec 24 run</span>
              <span className="text-orange-300 font-medium">29 API errors</span>
            </div>
            <AttemptStackBar passed={7} failed={0} errors={29} height={8} />
          </div>
          <div className="rounded-xl border border-white/10 bg-bg-panel p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 type-label">
              <span className="text-zinc-300">Dec 25 re-run</span>
              <span className="text-emerald-300 font-medium">0 API errors</span>
            </div>
            <AttemptStackBar passed={35} failed={1} errors={0} height={8} />
          </div>
        </div>
      </article>
    </div>
  );
}
