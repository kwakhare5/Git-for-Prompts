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
            <span className="block text-zinc-400 mb-1.5">grocer-router · v11 -&gt; v12</span>
            <span className="block px-2 py-1 rounded bg-emerald-500/15 text-emerald-200">
              + Never infer quantity from pack sizes (500ml, 1L, pack of 4).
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
          <p className="type-label text-zinc-400">Grocer v12 · 36 holdout cases</p>
          <AttemptStackBar passed={35} failed={1} errors={0} height={10} />
          <div className="flex flex-wrap items-center justify-between gap-2 type-number text-xs text-zinc-400">
            <span className="text-emerald-300">35 pass</span>
            <span className="text-rose-300">1 fail</span>
            <span className="text-zinc-400">0 error</span>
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
            <span>Sample compare · range crosses 0</span>
            <span className="text-zinc-200 type-number">CAN&apos;T TELL</span>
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
            <span className="px-2.5 py-1 rounded bg-orange-500/15 text-orange-300">
              Quota hit · 29 err
            </span>
            <span className="text-zinc-500" aria-hidden="true">→</span>
            <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300">
              Re-run · 35/36
            </span>
          </div>
          <p className="type-label text-zinc-400">
            Isolates API quota errors from real prompt regressions.
          </p>
        </div>
      </article>
    </div>
  );
}
