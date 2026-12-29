import { AttemptStackBar } from '@/components/domain/evals/eval-charts';

export function HowItWorksAnimated() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
      <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-3">
        <h2 className="font-serif type-landing-h2 text-zinc-100">How it works</h2>
        <p className="type-small text-zinc-400 leading-relaxed max-w-xs">
          Save your edit, repeat your tests, then compare the new version to the old one.
        </p>
      </div>

      <ol className="lg:col-span-8 divide-y divide-white/10 border-t border-b border-white/10">
        <li className="py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1 max-w-md min-w-0">
            <h3 className="type-h3 text-zinc-100 text-lg">Save a version</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Store prompt text, model name, and settings together.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 type-number text-xs">
            <span className="px-2.5 py-1 rounded-md border border-white/10 bg-bg-panel text-zinc-400">
              v11
            </span>
            <span className="text-zinc-600" aria-hidden="true">to</span>
            <span className="px-2.5 py-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              v12
            </span>
          </div>
        </li>

        <li className="py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1 max-w-md min-w-0">
            <h3 className="type-h3 text-zinc-100 text-lg">Run repeat tests</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Repeat each case on the same split so flaky answers show up.
            </p>
          </div>
          <div className="w-full sm:w-48 space-y-1.5 shrink-0">
            <AttemptStackBar passed={35} failed={1} errors={0} height={8} />
            <div className="flex items-center justify-between type-number text-xs text-zinc-400">
              <span className="text-emerald-300">35 passed</span>
              <span className="text-rose-300">1 failed</span>
            </div>
          </div>
        </li>

        <li className="py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1 max-w-md min-w-0">
            <h3 className="type-h3 text-zinc-100 text-lg">Compare changes</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Get a plain verdict before you ship or roll back.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0 text-xs font-medium">
            <span className="px-2.5 py-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              Better
            </span>
            <span className="px-2.5 py-1 rounded-md border border-red-500/25 bg-red-500/10 text-red-300">
              Worse
            </span>
            <span className="px-2.5 py-1 rounded-md border border-white/15 bg-bg-panel text-zinc-300">
              Can&apos;t tell
            </span>
          </div>
        </li>
      </ol>
    </div>
  );
}
