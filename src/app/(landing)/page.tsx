import Link from 'next/link';
import { ArrowRight, GitBranch, ShieldCheck, Terminal } from 'lucide-react';
import type { BisectStep, Version } from '@gfp/core';
import {
  BisectStepRail,
  KappaGauge,
} from '@/components/domain/evals/eval-charts';
import { LuckVsProofSimulator } from '@/components/website/luck-vs-proof-simulator';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';

export const dynamic = 'force-static';

function demoVersion(versionNumber: number): Version {
  return {
    id: `demo-v${versionNumber}`,
    promptId: 'demo-grocer',
    versionNumber,
    content: '',
    bundle: null,
    commitMessage: null,
    variables: ['orderText'],
    createdBy: 'demo',
    createdAt: '2026-12-07T00:00:00.000Z',
  };
}

function demoCompareResult(
  versionAId: string,
  versionBId: string,
  passRateA: number,
  passRateB: number,
  verdict: 'WORSE' | 'CANT_TELL',
  ciLow: number,
  ciHigh: number
) {
  const gapPoints = Math.round((passRateB - passRateA) * 100);
  return {
    versionAId,
    versionBId,
    split: 'dev' as const,
    runsPerCase: 5,
    verdict,
    gapPoints,
    ciLow,
    ciHigh,
    passRateA,
    passRateB,
    pairedCases: 20,
    totalCases: 20,
    errorRateA: 0,
    errorRateB: 0,
    errorCountA: 0,
    errorCountB: 0,
    totalAttemptsA: 100,
    totalAttemptsB: 100,
    totalTokensIn: null,
    totalTokensOut: null,
    totalDurationMs: null,
    weakJudgeWarning: false,
    perCase: [],
  };
}

const DEMO_V2 = demoVersion(2);
const DEMO_V3 = demoVersion(3);
const DEMO_V4 = demoVersion(4);
const DEMO_V5 = demoVersion(5);

const DEMO_BISECT_STEPS: BisectStep[] = [
  {
    versionA: DEMO_V2,
    versionB: DEMO_V5,
    result: demoCompareResult('demo-v2', 'demo-v5', 0.86, 0.52, 'WORSE', -47, -21),
  },
  {
    versionA: DEMO_V2,
    versionB: DEMO_V3,
    result: demoCompareResult('demo-v2', 'demo-v3', 0.86, 0.85, 'CANT_TELL', -10, 8),
  },
  {
    versionA: DEMO_V3,
    versionB: DEMO_V5,
    result: demoCompareResult('demo-v3', 'demo-v5', 0.85, 0.52, 'WORSE', -45, -19),
  },
  {
    versionA: DEMO_V3,
    versionB: DEMO_V4,
    result: demoCompareResult('demo-v3', 'demo-v4', 0.85, 0.54, 'WORSE', -43, -18),
  },
];

const CLI_WORKFLOW_COMMANDS = [
  {
    cmd: 'gfp test-import grocer cases.csv',
    detail: 'Bulk import real test cases from JSON or CSV',
  },
  {
    cmd: 'gfp split grocer',
    detail: 'Lock a one-time 50/50 dev and held-out split',
  },
  {
    cmd: 'gfp run grocer -n 5',
    detail: 'Run 5 repeats per case and keep every attempt',
  },
  {
    cmd: 'gfp compare grocer 3 4 -n 5',
    detail: '2,000-resample paired bootstrap 95% CI verdict',
  },
  {
    cmd: 'gfp label grocer 4',
    detail: 'Hand-label saved model outputs pass, fail, or skip',
  },
  {
    cmd: 'gfp judge-check grocer',
    detail: 'Check Cohen’s kappa plus order-swap and repeat flips',
  },
  {
    cmd: 'gfp bisect grocer 2 5 -n 5',
    detail: 'Binary-search versions and print the culprit word diff',
  },
] as const;

export default function Home() {
  return (
    <main className="bg-bg-page text-zinc-100 overflow-x-clip">
      {/* Screen 1: Hero + Luck vs. Proof Simulator */}
      <section className="bg-halo bg-ruled border-b border-white/10">
        <div className="section-shell section-block">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-6 min-w-0">
              <p className="type-label text-zinc-400">
                Git for Prompts · Honest Evals &amp; Regression Bisecting
              </p>

              <h1 className="type-h1 text-zinc-100">
                Proof over guesswork for your AI prompts.
              </h1>

              <p className="type-body text-zinc-400 leading-relaxed">
                AI answers change from run to run, so testing a prompt once proves nothing. Run repeat evaluations without hiding judge errors, check AI judge agreement against your own labels, and bisect the exact edit that broke quality.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/dashboard"
                  className="btn-site-primary btn-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                >
                  <span>Open studio</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
                <CliCopyButton command="npx gitforprompts init" />
              </div>

              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 type-small text-zinc-400">
                <div>
                  <span className="text-zinc-200 font-medium block">
                    CLI + Web Studio
                  </span>
                  <span>Shared @gfp/core engine across SQLite and Postgres</span>
                </div>
                <div>
                  <span className="text-zinc-200 font-medium block">
                    Zero paid keys required
                  </span>
                  <span>Runs on Groq, OpenRouter free models, or local Ollama</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <LuckVsProofSimulator />
            </div>
          </div>
        </div>
      </section>

      {/* Screen 2: 3-Card Bento (Judge Calibration F3, Dev/Held-Out Split F5, Regression Bisect F4) */}
      <section className="border-b border-white/10">
        <div className="section-shell section-block space-y-8">
          <div className="max-w-2xl space-y-3">
            <h2 className="type-h2 text-zinc-100">
              Check the judge, protect held-out data, isolate bad edits.
            </h2>
            <p className="type-body text-zinc-400">
              Every comparison enforces error isolation, judge calibration checks, and a strict split between tuning data and final verification.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Bento Card 1: Judge Calibration (F3) */}
            <article className="panel p-6 flex flex-col justify-between gap-6 min-w-0">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="type-h3 text-zinc-100">Judge calibration</h3>
                  <span className="type-label text-xs px-2 py-0.5 rounded-md border border-white/10 text-zinc-300">
                    F3
                  </span>
                </div>
                <p className="type-small text-zinc-400">
                  Hand-label ~40 saved model outputs, then measure agreement with the AI judge plus order-swap and repeat consistency.
                </p>

                <KappaGauge kappa={0.74} band="good" />
              </div>

              <dl className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <dt className="type-label text-zinc-400">Raw agreement</dt>
                  <dd className="type-number text-lg text-zinc-100">87.5%</dd>
                </div>
                <div className="space-y-1">
                  <dt className="type-label text-zinc-400">Order-swap flip</dt>
                  <dd className="type-number text-lg text-zinc-100">5.0%</dd>
                </div>
                <div className="space-y-1">
                  <dt className="type-label text-zinc-400">Plain repeat flip</dt>
                  <dd className="type-number text-lg text-zinc-100">2.5%</dd>
                </div>
              </dl>
            </article>

            {/* Bento Card 2: Dev / Held-Out Split (F5) */}
            <article className="panel p-6 flex flex-col justify-between gap-6 min-w-0">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="type-h3 text-zinc-100">Dev and held-out split</h3>
                  <span className="type-label text-xs px-2 py-0.5 rounded-md border border-white/10 text-zinc-300">
                    F5
                  </span>
                </div>
                <p className="type-small text-zinc-400">
                  Randomly split cases 50/50 once. Routine compares and bisects stay on dev; any test added later defaults to dev so held-out stays frozen.
                </p>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between type-label text-xs text-zinc-300 tabular-nums">
                    <span>dev (20 cases · 50%)</span>
                    <span>held-out (20 cases · 50%)</span>
                  </div>
                  <div
                    role="img"
                    aria-label="50 percent dev split and 50 percent frozen held-out split"
                    className="h-2.5 w-full rounded-full overflow-hidden flex border border-white/10"
                  >
                    <div className="w-1/2 bg-blue-600" />
                    <div className="w-1/2 bg-emerald-500" />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 type-small">
                  <span className="text-zinc-400 inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.5} />
                    Single-look guard (<code className="font-mono text-xs text-zinc-200">held_out_runs</code>)
                  </span>
                  <span className="type-label text-xs text-emerald-300 tabular-nums">
                    1 of 1 clean run
                  </span>
                </div>
                <p className="type-small text-zinc-400">
                  Evaluating the held-out split more than once logs an explicit overfitting warning across the studio and CLI.
                </p>
              </div>
            </article>

            {/* Bento Card 3: Regression Bisect (F4) */}
            <article className="panel p-6 lg:col-span-2 space-y-5 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex items-center gap-2.5">
                    <GitBranch className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={1.5} />
                    <h3 className="type-h3 text-zinc-100">Regression bisect</h3>
                  </div>
                  <p className="type-small text-zinc-400">
                    Binary-search between a known-good prompt and a broken version using paired bootstrap checks. Halts cleanly on CAN&apos;T TELL or &gt;10% errors instead of guessing.
                  </p>
                </div>
                <span className="type-label text-xs px-2 py-0.5 rounded-md border border-white/10 text-zinc-300">
                  F4
                </span>
              </div>

              <div className="pt-4 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 min-w-0">
                  <BisectStepRail
                    steps={DEMO_BISECT_STEPS}
                    culpritVersionNumber={4}
                  />
                </div>

                <div className="lg:col-span-5 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="type-label text-zinc-200 font-medium">
                      Culprit word diff (v3 → v4)
                    </span>
                    <code className="font-mono text-xs text-sky-300">
                      systemPrompt
                    </code>
                  </div>

                  <pre className="bg-bg-panel border border-white/10 rounded-lg p-4 font-mono text-xs leading-relaxed text-zinc-300 overflow-x-auto">
                    <code>
                      <span className="block text-zinc-400">
                        Extract item names and quantities from customer messages.
                      </span>
                      <span className="block bg-rose-500/15 text-rose-300 px-1 -mx-1 rounded">
                        - Preserve fractional units like 1/2 kg and 250 ml as written.
                      </span>
                      <span className="block bg-emerald-500/15 text-emerald-300 px-1 -mx-1 rounded">
                        + Round all item quantities up to whole integer units.
                      </span>
                    </code>
                  </pre>

                  <p className="type-small text-zinc-400">
                    Reuses stored <code className="font-mono text-xs text-zinc-200">dev</code> attempts when N runs already exist, or pass <code className="font-mono text-xs text-zinc-200">--fresh</code> to re-run from scratch.
                  </p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Screen 3: CLI Workflow + Dual Real-World Study Harness */}
      <section className="bg-horizon border-b border-white/10">
        <div className="section-shell section-block space-y-8">
          <div className="max-w-2xl space-y-3">
            <h2 className="type-h2 text-zinc-100">
              One workflow across CLI and two real-world studies.
            </h2>
            <p className="type-body text-zinc-400">
              Run the full loop locally with SQLite or in the web studio with Postgres, and measure prompt edits on messy real-world tasks rather than synthetic cases.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* CLI command sequence */}
            <div className="panel p-6 lg:col-span-7 min-w-0 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-zinc-300 shrink-0" strokeWidth={1.5} />
                  <h3 className="type-h3 text-zinc-100">CLI evaluation loop</h3>
                </div>
                <code className="font-mono text-xs text-zinc-400">
                  packages/cli
                </code>
              </div>

              <ol className="divide-y divide-white/10 border-t border-white/10">
                {CLI_WORKFLOW_COMMANDS.map((item) => (
                  <li
                    key={item.cmd}
                    className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                  >
                    <code className="font-mono text-xs sm:text-[13px] text-zinc-100 break-words">
                      <span className="text-zinc-500 select-none">$ </span>
                      {item.cmd}
                    </code>
                    <span className="type-small text-zinc-400 sm:text-right">
                      {item.detail}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Dual Real-World Study Harness (F8) */}
            <div className="panel p-6 lg:col-span-5 min-w-0 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="type-h3 text-zinc-100">Dual real-world study</h3>
                <span className="type-label text-xs px-2 py-0.5 rounded-md border border-white/10 text-zinc-300">
                  F8
                </span>
              </div>

              <div className="space-y-4 divide-y divide-white/10 border-t border-white/10 pt-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="type-small font-semibold text-zinc-100">
                      1. Grocer order parsing
                    </span>
                    <span className="type-label text-xs text-zinc-400">
                      ~40 real cases
                    </span>
                  </div>
                  <p className="type-small text-zinc-400">
                    Turns natural grocery messages like &ldquo;2 kg onions and a litre of milk&rdquo; into structured order items across 5–10 prompt versions with a planted regression.
                  </p>
                </div>

                <div className="pt-4 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="type-small font-semibold text-zinc-100">
                      2. Open-World Triage
                    </span>
                    <span className="type-label text-xs text-zinc-400">
                      ~40 real cases
                    </span>
                  </div>
                  <p className="type-small text-zinc-400">
                    A messy extraction and classification task from real-world data (never memorized benchmarks like MMLU or GSM8K) to test generalization beyond one app.
                  </p>
                </div>

                <div className="pt-4 space-y-1.5">
                  <span className="type-label text-zinc-300 block">
                    Honest scope &amp; limits
                  </span>
                  <p className="type-small text-zinc-400">
                    Single-turn prompts only. ~20 dev / ~20 held-out cases produce wide confidence intervals and frequent <code className="font-mono text-xs text-zinc-200">CAN&apos;T TELL</code> verdicts — by design, so noise is never sold as a win.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 4: Minimal Honest Footer */}
      <footer className="bg-bg-page">
        <div className="section-shell py-12 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="type-small font-semibold text-zinc-100">
                Git for Prompts · MIT License
              </p>
              <p className="type-small text-zinc-400">
                Portfolio and learning project for prompt versioning, repeat evals, judge calibration, and bisecting.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/dashboard"
                className="btn-secondary btn-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                Open studio
              </Link>
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost tab-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                <GithubIcon className="w-4 h-4 text-zinc-400 shrink-0" />
                <span>GitHub</span>
              </a>
            </div>
          </div>

          <p className="pt-6 border-t border-white/10 type-small text-zinc-400 leading-relaxed">
            Honest positioning &amp; prior art: Git for Prompts does not replace full production evaluation platforms — if you need a mature production tool, use{' '}
            <span className="text-zinc-200">promptfoo</span>,{' '}
            <span className="text-zinc-200">Inspect</span>, or{' '}
            <span className="text-zinc-200">Langfuse</span>. Inspired by prior work including{' '}
            <span className="text-zinc-200">prompt-bisect</span> and{' '}
            <span className="text-zinc-200">GEPA</span> (Agrawal et al., 2025).
          </p>
        </div>
      </footer>
    </main>
  );
}
