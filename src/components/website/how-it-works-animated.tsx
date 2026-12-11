'use client';

import { useEffect, useState } from 'react';

const STEPS = [
  {
    step: '01',
    title: 'Save & split 50/50',
    summary: 'Import cases, split them, and reserve the held-out set for your final check.',
    cmd: 'gitforprompts split grocer-router --seed 42',
    outcome: 'The Grocer example has 20 dev cases and 20 held-out cases.',
    dotClass: 'bg-blue-300',
    topBarActive: 'bg-blue-400/70',
    badgeActive: 'border-blue-400/40 bg-bg-card text-blue-200',
    cmdActive: 'text-blue-200',
  },
  {
    step: '02',
    title: 'Repeat each dev case',
    summary: 'Run each dev case multiple times to see how results vary.',
    cmd: 'gitforprompts run grocer-router -n 3',
    outcome: 'Each attempt is saved separately. Pass rates use valid attempts.',
    dotClass: 'bg-emerald-300',
    topBarActive: 'bg-emerald-400/70',
    badgeActive: 'border-emerald-400/40 bg-bg-card text-emerald-200',
    cmdActive: 'text-emerald-200',
  },
  {
    step: '03',
    title: 'Calibrate the judge',
    summary: 'Hand-label saved outputs, then measure judge agreement and flip rates.',
    cmd: 'gitforprompts label grocer-router',
    outcome: "Then run judge-check to measure Cohen's κ and check order-swap and repeat flips",
    dotClass: 'bg-orange-300',
    topBarActive: 'bg-orange-400/70',
    badgeActive: 'border-orange-400/40 bg-bg-card text-orange-200',
    cmdActive: 'text-orange-200',
  },
  {
    step: '04',
    title: 'Compare & investigate regressions',
    summary: 'Use confidence intervals to see which changes have clear evidence.',
    cmd: 'gitforprompts bisect grocer-router 8 9',
    outcome: 'Bisect shows the edit when the comparisons are decisive and stops when the result is uncertain',
    dotClass: 'bg-red-300',
    topBarActive: 'bg-red-400/70',
    badgeActive: 'border-red-400/40 bg-bg-card text-red-200',
    cmdActive: 'text-red-200',
  },
] as const;

export function HowItWorksAnimated() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STEPS.length);
    }, 3600);

    return () => window.clearInterval(timer);
  }, [paused]);

  const current = STEPS[activeIndex];

  return (
    <div
      className="space-y-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* 4 Clean Columns with Top Hairline Indicator Above Each Step */}
      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-6">
        {STEPS.map((item, idx) => {
          const isActive = idx === activeIndex;

          return (
            <li key={item.step} className="min-w-0">
              <button
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPaused(true);
                }}
                onFocus={() => setActiveIndex(idx)}
                aria-current={isActive ? 'step' : undefined}
                className="group w-full text-left cursor-pointer min-h-11 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
              >
                {/* Top 2px Hairline Segment (sits cleanly above, never through numbers) */}
                <div
                  className={`h-0.5 w-full rounded-full transition-colors duration-500 ${
                    isActive
                      ? item.topBarActive
                      : 'bg-white/10 group-hover:bg-white/25'
                  }`}
                />

                <div className="pt-5 space-y-3">
                  <span
                    className={`w-8 h-8 rounded-full border inline-flex items-center justify-center type-number text-xs font-medium transition-colors duration-300 ${
                      isActive
                        ? item.badgeActive
                        : 'border-white/10 bg-bg-card text-zinc-400 group-hover:border-white/25 group-hover:text-zinc-200'
                    }`}
                  >
                    {item.step}
                  </span>

                  <div className="space-y-2 pr-2">
                    <div
                      className={`type-h3 transition-colors duration-300 ${
                        isActive
                          ? 'text-zinc-100'
                          : 'text-zinc-300 group-hover:text-zinc-100'
                      }`}
                    >
                      {item.title}
                    </div>
                    <p
                      className={`type-small leading-relaxed transition-colors duration-300 ${
                        isActive ? 'text-zinc-300' : 'text-zinc-400'
                      }`}
                    >
                      {item.summary}
                    </p>
                  </div>

                  <div className="pt-0.5">
                    <code
                      className={`font-mono text-xs transition-colors duration-300 ${
                        isActive
                          ? item.cmdActive
                          : 'text-zinc-500 group-hover:text-zinc-400'
                      }`}
                    >
                      $ {item.cmd}
                    </code>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Subtle Single-Line Readout Bar */}
      <div className="pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-300 ${current.dotClass}`}
            aria-hidden="true"
          />
          <span className="type-small text-zinc-300">{current.outcome}</span>
        </div>
        <span className="type-label text-zinc-500">
          Step {current.step} of 0{STEPS.length}
        </span>
      </div>
    </div>
  );
}
