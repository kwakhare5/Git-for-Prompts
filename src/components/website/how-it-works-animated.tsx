'use client';

import { useEffect, useState } from 'react';

const STEPS = [
  {
    step: '01',
    title: 'Split your tests 50/50',
    summary: 'Add test cases and keep half aside for your final check.',
    cmd: 'gitforprompts split grocer-router --seed 42',
    outcome: 'The Grocer example has 20 dev tests and 20 held-out tests.',
    dotClass: 'bg-blue-300',
    topBarActive: 'bg-blue-400/70',
    badgeActive: 'border-blue-400/40 bg-bg-card text-blue-200',
    cmdActive: 'text-blue-200',
  },
  {
    step: '02',
    title: 'Run each test multiple times',
    summary: 'See if the AI gives consistent answers or flaky ones.',
    cmd: 'gitforprompts run grocer-router -n 3',
    outcome: 'Every run is saved separately. Pass rates only count valid runs.',
    dotClass: 'bg-emerald-300',
    topBarActive: 'bg-emerald-400/70',
    badgeActive: 'border-emerald-400/40 bg-bg-card text-emerald-200',
    cmdActive: 'text-emerald-200',
  },
  {
    step: '03',
    title: 'Check the AI grader',
    summary: 'Grade a few answers yourself and see how well the AI agrees.',
    cmd: 'gitforprompts label grocer-router',
    outcome: 'Run judge-check to see your agreement score (kappa) and flip rate.',
    dotClass: 'bg-orange-300',
    topBarActive: 'bg-orange-400/70',
    badgeActive: 'border-orange-400/40 bg-bg-card text-orange-200',
    cmdActive: 'text-orange-200',
  },
  {
    step: '04',
    title: 'Compare and find breaks',
    summary: 'Check if a change really helped, or track down the edit that broke it.',
    cmd: 'gitforprompts bisect grocer-router 8 9',
    outcome: 'Finds the bad edit when the gap is clear, and stops early when unsure.',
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
    </div>
  );
}
