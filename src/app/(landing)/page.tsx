import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  Code2,
  Keyboard,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { BentoGrid } from '@/components/website/bento-grid';
import { HeroEvalPreview } from '@/components/website/hero-eval-preview';
import { HeroLensWave } from '@/components/website/hero-lens-wave';
import { HowItWorksAnimated } from '@/components/website/how-it-works-animated';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';

export const dynamic = 'force-static';
export const metadata: Metadata = { alternates: { canonical: '/' } };

const CLI_SESSION = `$ gitforprompts run grocer-router -v 9 -n 3
55 of 58 valid attempts passed (94.8%). 2 errors.

$ gitforprompts compare grocer-router 8 9 -n 3
CAN'T TELL · −5.0 points · 95% CI −15.0 to 0.0`;

const STUDIO_SPECS = [
  {
    title: 'Monaco editor & diffs',
    body: 'Edit prompt templates, model parameters, and variables together, then inspect side-by-side diffs.',
    icon: Code2,
    iconClass: 'text-blue-300',
  },
  {
    title: 'Live progress and saved attempts',
    body: 'Run, Compare, and Bisect save attempts as they finish. Retry after a quota reset or interruption to reuse compatible attempts. Each prompt can run one evaluation at a time.',
    icon: Zap,
    iconClass: 'text-emerald-300',
  },
  {
    title: 'Keyboard shortcuts for labels',
    body: 'Review saved outputs with P to pass, F to fail, or S to skip before checking judge agreement.',
    icon: Keyboard,
    iconClass: 'text-orange-300',
  },
  {
    title: 'Cost & latency tracking',
    body: 'Execution and judge tokens plus duration recorded per attempt and summed across runs, compares, bisect, and judge checks.',
    icon: Activity,
    iconClass: 'text-purple-300',
  },
] as const;

const FAQS = [
  {
    q: 'Who is Git for Prompts built for?',
    a: 'Developers tuning single-turn AI prompts who want to measure the effect of each edit across repeated test cases.',
  },
  {
    q: "Why does compare sometimes return CAN'T TELL?",
    a: 'Small test sets and noisy outputs can leave a result uncertain. A decisive verdict requires usable pairs for at least 10 cases and 90% of the selected cases, plus a 95% confidence interval that excludes zero.',
  },
  {
    q: 'How are timeouts or invalid judge replies handled?',
    a: 'Failed calls and malformed judge replies count as errors. Pass rates use valid attempts. A run with more than 10% errors is marked UNRELIABLE.',
  },
  {
    q: 'Which model providers can I use?',
    a: 'Use Groq or OpenRouter with a provider key and an available model. Free-tier access depends on your provider. For local model calls, use the CLI with Ollama on your machine. A self-hosted studio can use Ollama when its server can reach it.',
  },
  {
    q: 'How does the 50/50 split help limit overfitting?',
    a: 'Use dev cases while tuning and reserve held-out cases for a final check. New cases start in dev. Running held-out more than once triggers a caution banner.',
  },
  {
    q: 'What works locally?',
    a: 'The CLI stores prompt versions, test cases, attempts, and labelled outputs in local SQLite without a Git for Prompts account. The web studio stores workspaces in PostgreSQL behind Clerk sign-in. Evaluations target single-turn prompts.',
  },
] as const;

export default function Home() {
  return (
    <main className="bg-bg-page text-zinc-100 overflow-x-clip">
      {/* 1. Unified Hero + Full-Size Exact Dashboard Replica */}
      <section className="hero-section relative overflow-hidden border-b border-white/10">
        <HeroLensWave />
        <div className="section-shell relative z-10">
          <div className="max-w-4xl mx-auto text-center space-y-5 animate-rise-in">
            <h1 className="font-serif type-landing-display text-zinc-100">
              Prompt version control,
              <br className="hidden sm:inline" /> built for repeat evals
            </h1>

            <p className="type-landing-lead text-zinc-400 max-w-2xl mx-auto animate-rise-in-delay-1">
              AI outputs vary between runs. Save prompt versions, repeat test cases, check judge
              agreement, and investigate regressions.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-3 animate-rise-in-delay-2">
              <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
                <span>Open studio</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <a href={CLI_QUICKSTART_URL} className="btn-secondary tab-interactive !min-h-11 !px-5">
                CLI setup
              </a>
            </div>
          </div>

          <div id="studio-preview" className="hero-preview-gap animate-rise-in-delay-2">
            <HeroEvalPreview />
          </div>
        </div>
      </section>

      {/* 2. Asymmetric 6-Column Feature Bento Grid with Motion Graphics */}
      <section id="features" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Version control and statistical evals in one workflow
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Save prompt and model settings together, measure consistency across runs, and compare
              the results before shipping.
            </p>
          </div>

          <div className="mt-14 lg:mt-16">
            <BentoGrid />
          </div>
          <p className="type-small text-zinc-400 mt-5">
            In the Grocer router study, v8 passed 60 of 60 dev attempts and v9 (planted regression)
            passed 55 of 58 valid attempts with 2 errors (94.8%), yielding CAN&apos;T TELL (-5.0
            pts, 95% CI -15.0 to 0.0). A separate 10-case dev smoke check with deterministic grading
            passed 9 of 9 valid attempts on v8 (1 provider error) and 9 of 10 on v9, catching the
            same reorder routing error. Full 10-version sweeps, a paired held-out comparison, and 40
            self-labelled outputs remain for Phase 2.{' '}
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts/blob/HEAD/docs/f8-study.md"
              className="inline-flex items-center min-h-11 text-zinc-200 underline underline-offset-4 hover:text-white"
            >
              Read the study report
            </a>
          </p>
        </div>
      </section>

      {/* 3. Animated Open How It Works Section (No Giant Box) */}
      <section id="how-it-works" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">How it works in four steps</h2>
            <p className="type-landing-lead text-zinc-400">
              Track errors and elapsed time for each attempt, plus token counts when the provider
              reports them.
            </p>
          </div>

          <div className="mt-14 lg:mt-16">
            <HowItWorksAnimated />
          </div>
        </div>
      </section>

      {/* 4. CLI & Web Studio Showcase */}
      <section id="cli" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Use in your terminal or web studio
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Build the current CLI from the repository, then run this command from the repository
              root to start a local project.
            </p>
            <CliCopyButton command="node packages/cli/dist/index.js init" />
          </div>

          <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card overflow-hidden min-w-0">
              <div className="h-11 border-b border-white/10 bg-bg-panel px-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400/60" />
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/60" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/60" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-orange-300 shrink-0" strokeWidth={1.5} />
                    <span className="type-small font-semibold text-zinc-100">Initial Grocer study</span>
                  </div>
                </div>
              </div>

              <pre className="p-6 lg:p-7 font-mono text-xs sm:text-[13px] leading-relaxed text-zinc-200 overflow-x-auto">
                <code>
                  {CLI_SESSION}
                  <span
                    aria-hidden="true"
                    className="inline-block w-2 h-3.5 bg-emerald-300/80 align-middle ml-1 animate-cursor-blink"
                  />
                </code>
              </pre>
            </div>

            <div className="lg:col-span-5 min-w-0 space-y-4">
              <div className="flex items-center gap-2.5 pb-1">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={1.5} />
                <h3 className="type-h3 text-zinc-100 text-lg">CLI &amp; Web Studio</h3>
              </div>

              <ul className="divide-y divide-white/10 border-t border-b border-white/10">
                {STUDIO_SPECS.map((spec) => {
                  const Icon = spec.icon;
                  return (
                    <li key={spec.title} className="py-5 space-y-1.5">
                      <div className="flex items-center gap-2 type-h3 text-zinc-100">
                        <Icon className={`w-4 h-4 shrink-0 ${spec.iconClass}`} strokeWidth={1.5} />
                        <span>{spec.title}</span>
                      </div>
                      <p className="type-small text-zinc-400 leading-relaxed pl-6">{spec.body}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Large Sticky FAQ */}
      <section id="faq" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-10 lg:gap-14 items-start">
            <div className="lg:sticky lg:top-24 space-y-4">
              <h2 className="font-serif type-landing-h2 text-zinc-100">Questions</h2>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {FAQS.map((item) => (
                <details key={item.q} className="group">
                  <summary className="list-none cursor-pointer py-6 min-h-14 flex items-center justify-between gap-6 text-[17px] font-medium text-zinc-100 hover:text-white leading-snug">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="w-5 h-5 text-zinc-400 shrink-0 transition-transform duration-200 group-open:rotate-180"
                      strokeWidth={1.5}
                    />
                  </summary>
                  <p className="pb-6 text-[15px] text-zinc-400 leading-relaxed pr-8">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Concise Closing CTA */}
      <section className="py-24 lg:py-32 border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <h2 className="font-serif type-landing-h2 text-zinc-100">Ready to test your prompts?</h2>
            <p className="type-landing-lead text-zinc-400">
              Run evaluations locally in your terminal or open the web studio.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
                <span>Open studio</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary tab-interactive !min-h-11 !px-5"
              >
                <GithubIcon className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>GitHub</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer with Credits */}
      <footer className="bg-bg-page py-12">
        <div className="section-shell flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 type-small">
            <span className="inline-flex items-center gap-2 font-semibold text-zinc-100">
              <span className="w-2 h-2 rounded-full bg-emerald-400/80" aria-hidden="true" />
              Git for Prompts
            </span>
            <span className="text-zinc-600">·</span>
            <span className="inline-flex items-center gap-1.5 text-zinc-400">
              <span>Built by</span>
              <a
                href="https://github.com/kwakhare5"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white underline-offset-4 hover:underline min-h-11 md:min-h-8 transition-colors"
              >
                <GithubIcon className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                <span>Karan Wakhare</span>
              </a>
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-400">MIT License</span>
          </div>

          <nav aria-label="Footer links" className="flex flex-wrap items-center gap-x-5 gap-y-2 type-small">
            <Link
              href="/#studio-preview"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center min-h-11 md:min-h-8"
            >
              Preview
            </Link>
            <Link
              href="/#features"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center min-h-11 md:min-h-8"
            >
              Features
            </Link>
            <Link
              href="/#how-it-works"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center min-h-11 md:min-h-8"
            >
              How it works
            </Link>
            <Link
              href="/#cli"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center min-h-11 md:min-h-8"
            >
              CLI
            </Link>
            <Link
              href="/#faq"
              className="text-zinc-400 hover:text-zinc-100 inline-flex items-center min-h-11 md:min-h-8"
            >
              FAQ
            </Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
