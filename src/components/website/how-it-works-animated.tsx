'use client';

import { useEffect, useState } from 'react';

const STEPS = [
  {
    step: '01',
    title: 'Save & split 50/50',
    summary: 'Freeze half of your test cases in held-out so routine tuning only touches dev.',
    cmd: 'gfp split grocer',
    outcome: 'Locks 20 held-out cases once · new cases default to dev',
    dotClass: 'bg-blue-300',
    railClass: 'bg-blue-400/75',
    nodeActive: 'border-blue-400/45 bg-blue-500/10 text-blue-200',
    cmdActive: 'text-blue-200',
  },
  {
    step: '02',
    title: 'Repeat every test 5×',
    summary: 'Expose flaky outputs and isolate judge timeouts or malformed replies as errors.',
    cmd: 'gfp run grocer -n 5',
    outcome: 'Records every attempt separately · broken judge calls never count as failures',
    dotClass: 'bg-emerald-300',
    railClass: 'bg-emerald-400/75',
    nodeActive: 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200',
    cmdActive: 'text-emerald-200',
  },
  {
    step: '03',
    title: 'Check the AI judge',
    summary: 'Hand-label ~40 replies first to confirm your judge agrees before trusting scores.',
    cmd: 'gfp judge-check grocer',
    outcome: "Measures Cohen's κ against human labels · checks order-swap & repeat flips",
    dotClass: 'bg-orange-300',
    railClass: 'bg-orange-400/75',
    nodeActive: 'border-orange-400/45 bg-orange-500/10 text-orange-200',
    cmdActive: 'text-orange-200',
  },
  {
    step: '04',
    title: 'Compare & isolate drops',
    summary: 'Check 95% confidence ranges across repeats and pinpoint the edit that broke things.',
    cmd: 'gfp bisect grocer 1 5',
    outcome: 'Runs 2,000 paired resamples · traces regressions to a single saved edit',
    dotClass: 'bg-pink-300',
    railClass: 'bg-pink-400/75',
    nodeActive: 'border-pink-400/45 bg-pink-500/10 text-pink-200',
    cmdActive: 'text-pink-200',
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
  const progressPercent = ((activeIndex + 1) / STEPS.length) * 100;

  return (
    <div
      className="space-y-8"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Subtle 1px Top Hairline Progress Rail */}
      <div className="relative">
        <div className="hidden lg:block absolute top-4 left-0 right-0 h-px bg-white/10">
          <div
            className={`h-full transition-all duration-700 ease-out ${current.railClass}`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-6">
          {STEPS.map((item, idx) => {
            const isActive = idx === activeIndex;
            const isPastOrActive = idx <= activeIndex;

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
                  className="group w-full text-left cursor-pointer space-y-4 min-h-11 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                >
                  {/* Step Node on Hairline */}
                  <div className="flex items-center gap-3">
                    <span
                      className={`relative z-10 w-8 h-8 rounded-full border inline-flex items-center justify-center type-number text-xs font-medium transition-all duration-500 ${
                        isActive
                          ? item.nodeActive
                          : isPastOrActive
                            ? 'border-white/25 bg-bg-page text-zinc-200'
                            : 'border-white/10 bg-bg-page text-zinc-500 group-hover:border-white/25 group-hover:text-zinc-300'
                      }`}
                    >
                      {item.step}
                    </span>
                    <span className="lg:hidden flex-1 h-px bg-white/10" aria-hidden="true" />
                  </div>

                  {/* Open Copy */}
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

                  {/* Quiet Single-Line CLI Hint */}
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
                </button>
              </li>
            );
          })}
        </ol>
      </div>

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
