'use client';

const STEPS = [
  {
    step: '01',
    title: 'Save a version',
    summary: 'Keep your prompt and model settings together.',
  },
  {
    step: '02',
    title: 'Run your tests',
    summary: 'Repeat each case so one lucky answer doesn’t fool you.',
  },
  {
    step: '03',
    title: 'Compare & ship',
    summary: 'Keep edits that win. Roll back the ones that don’t.',
  },
] as const;

export function HowItWorksAnimated() {
  return (
    <ol className="grid grid-cols-1 md:grid-cols-3 gap-5">
      {STEPS.map((item) => (
        <li
          key={item.step}
          className="rounded-2xl border border-white/10 bg-bg-card p-6 space-y-3 min-w-0"
        >
          <span className="w-8 h-8 rounded-full border border-white/15 bg-bg-panel inline-flex items-center justify-center type-number text-xs font-medium text-zinc-200">
            {item.step}
          </span>
          <div className="space-y-1.5">
            <h3 className="type-h3 text-zinc-100 text-lg">{item.title}</h3>
            <p className="type-small text-zinc-400 leading-relaxed">{item.summary}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
