'use client';

import {
  AttemptStackBar,
  BootstrapForestPlot,
} from '@/components/domain/evals/eval-charts';

export function BentoGrid() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
      <article className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Versions &amp; diffs</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Save every prompt and model setting together. See every word that changed.
          </p>
        </div>

        <pre className="bg-bg-panel border border-white/10 rounded-xl p-4 font-mono text-xs leading-relaxed text-zinc-300 overflow-x-auto">
          <code>
            <span className="block text-zinc-400 mb-1.5">grocer-router · v8 -&gt; v9</span>
            <span className="block px-2 py-1 rounded bg-rose-500/15 text-rose-200">
              - Repeating a past order is reorder, never add_items.
            </span>
          </code>
        </pre>
      </article>

      <article className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Multi-run tests</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Run each test multiple times to catch flaky answers and isolate API errors.
          </p>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-2.5">
          <p className="type-label text-zinc-400">Grocer v9 · dev run</p>
          <AttemptStackBar passed={55} failed={3} errors={2} height={10} />
          <div className="flex flex-wrap items-center justify-between gap-2 type-number text-xs text-zinc-400">
            <span className="text-emerald-300">55 pass</span>
            <span className="text-rose-300">3 fail</span>
            <span className="text-orange-300">2 error</span>
          </div>
        </div>
      </article>

      <article className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Side-by-side compare</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            If the gap isn&apos;t clear, it says CAN&apos;T TELL instead of guessing.
          </p>
        </div>

        <div className="bg-bg-panel border border-white/10 rounded-xl p-4 space-y-3">
          <BootstrapForestPlot gapPoints={-5} ciLow={-15} ciHigh={0} verdict="CANT_TELL" />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 type-label text-zinc-400">
            <span>Grocer v8 to v9 · 20 cases</span>
            <span className="text-zinc-200 type-number">95% CI -15.0..0.0</span>
          </div>
        </div>
      </article>

      <article className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card p-6 flex flex-col justify-between gap-6 min-w-0">
        <div className="space-y-2">
          <h3 className="type-h3 text-zinc-100 text-lg">Find what broke</h3>
          <p className="type-small text-zinc-400 leading-relaxed">
            Step back through saved versions to spot the edit that dropped pass rate.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-bg-panel p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 type-number text-xs">
            <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300">
              v8 · 100%
            </span>
            <span className="text-zinc-500" aria-hidden="true">→</span>
            <span className="px-2.5 py-1 rounded bg-zinc-500/15 text-zinc-200">
              v9 · 94.8%
            </span>
          </div>
          <p className="type-label text-zinc-400">
            Stops early when uncertain instead of blaming the wrong edit.
          </p>
        </div>
      </article>
    </div>
  );
}
