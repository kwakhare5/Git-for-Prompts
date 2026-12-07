import Link from 'next/link';
import {
  ArrowRight,
  ChevronDown,
  Code2,
  HelpCircle,
  KeyRound,
  Keyboard,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { BentoGrid } from '@/components/website/bento-grid';
import { HeroEvalPreview } from '@/components/website/hero-eval-preview';
import { HowItWorksAnimated } from '@/components/website/how-it-works-animated';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';

export const dynamic = 'force-static';

const CLI_SESSION = `$ npx gitforprompts init
Initialized .gitforprompts/bundles.db

$ gfp test-import grocer-router studies/grocer/cases.json
Imported 40 test cases into dev

$ gfp split grocer-router
Locked split: 20 dev · 20 held-out

$ gfp run grocer-router -n 5
v10: 16/20 cases (80% valid, 0 errors) · 48,120 tokens

$ gfp compare grocer-router 3 4 -n 5
WORSE (-38 pts · 95% CI -52 to -24)

$ gfp bisect grocer-router 1 5 -n 5
Found bad edit at v4 (diff printed below)`;

const STUDIO_SPECS = [
  {
    title: 'Monaco editor and word-level diffs',
    body: 'Edit system prompts, user templates, model parameters, and placeholders together, then inspect diffs between any two snapshots.',
    icon: Code2,
    iconClass: 'text-blue-300',
  },
  {
    title: 'Live streaming evaluation runs',
    body: 'Each test attempt saves to Postgres as it finishes so slower free-tier models never hit request timeouts.',
    icon: Zap,
    iconClass: 'text-emerald-300',
  },
  {
    title: 'Keyboard-driven human labeling',
    body: 'Review saved replies with P, F, and S shortcuts before running agreement and flip-rate checks.',
    icon: Keyboard,
    iconClass: 'text-orange-300',
  },
  {
    title: 'Scoped REST API delivery',
    body: 'Fetch the latest version at runtime using Bearer keys and GET /api/v1/prompts/:id/latest.',
    icon: KeyRound,
    iconClass: 'text-purple-300',
  },
] as const;

const FAQS = [
  {
    q: 'Who is Git for Prompts built for?',
    a: 'Anyone editing single-turn AI prompts who wants clear evidence after each edit instead of sending two or three messages by hand and hoping nothing broke.',
  },
  {
    q: "Why does compare sometimes say CAN'T TELL instead of picking a winner?",
    a: 'Small test sets and noisy model replies often overlap by chance. Rather than claiming a fake win, compare runs 2,000 paired bootstrap resamples and only reports BETTER or WORSE when the full 95% confidence range clears zero.',
  },
  {
    q: 'How are judge timeouts or malformed JSON handled?',
    a: 'Broken judge responses or failed API calls are recorded as errors rather than fake failures. They are excluded from pass rates, shown explicitly, and any run with more than 10% errors is marked UNRELIABLE.',
  },
  {
    q: 'Do I need paid API keys to use the CLI or web studio?',
    a: 'No. Both work with free-tier Groq or OpenRouter models as well as local Ollama, and let you configure the execution model and judge model independently.',
  },
  {
    q: 'How does the 50/50 split prevent overfitting?',
    a: 'Splitting locks half of your test cases into held-out once and routes new cases to dev by default. Routine compares and bisect use dev, and running held-out more than once triggers a visible caution banner.',
  },
  {
    q: 'Can I keep everything local without creating an account?',
    a: 'Yes. Running npx gitforprompts init stores prompt versions, test cases, attempts, human labels, and bisect results locally in SQLite (.gitforprompts/bundles.db) with zero cloud dependency.',
  },
] as const;

export default function Home() {
  return (
    <main className="bg-bg-page text-zinc-100 overflow-x-clip">
      {/* 1. Unified Hero + Full-Size Exact Dashboard Replica */}
      <section className="hero-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-4xl mx-auto text-center space-y-5 animate-rise-in">
            <h1 className="font-serif type-landing-display text-zinc-100">
              Prompt version control,
              <br className="hidden sm:inline" /> built for repeat evals
            </h1>

            <p className="type-landing-lead text-zinc-400 max-w-2xl mx-auto animate-rise-in-delay-1">
              AI replies vary from run to run. Save every edit, repeat each test case, verify your
              AI judge, and pinpoint the exact edit that caused a drop.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-3 animate-rise-in-delay-2">
              <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
                <span>Open studio</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <CliCopyButton command="npx gitforprompts init" />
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
              Built like Git for code, paired with repeat prompt testing
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Saved snapshots, repeat runs, confidence intervals, and judge checks in one workflow.
            </p>
          </div>

          <div className="mt-14 lg:mt-16">
            <BentoGrid />
          </div>
        </div>
      </section>

      {/* 3. Animated Open How It Works Section (No Giant Box) */}
      <section id="how-it-works" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">How it works in four steps</h2>
            <p className="type-landing-lead text-zinc-400">
              Every step records tokens, timing, and error counts without hiding missing data.
            </p>
          </div>

          <div className="mt-14 lg:mt-16">
            <HowItWorksAnimated />
          </div>
        </div>
      </section>

      {/* 4. Terminal & REST API Showcase */}
      <section id="cli" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Use in your terminal or web studio
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Work offline in SQLite from the CLI, or open the web studio for Monaco diffs, live
              streaming runs, and charts.
            </p>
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
                    <span className="type-small font-semibold text-zinc-100">Terminal session</span>
                  </div>
                </div>
                <code className="font-mono text-xs text-emerald-300/90">npx gitforprompts</code>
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
                <h3 className="type-h3 text-zinc-100 text-lg">Web Studio &amp; REST API</h3>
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
              <div className="inline-flex items-center gap-2 type-label text-yellow-300">
                <HelpCircle className="w-4 h-4" strokeWidth={1.5} />
                <span>Answers</span>
              </div>
              <h2 className="font-serif type-landing-h2 text-zinc-100">Questions</h2>
              <p className="type-landing-lead text-zinc-400 max-w-sm">
                Details on single-turn scope, repeat-run math, free-tier models, and test-set
                protection.
              </p>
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
            <div className="flex items-center justify-center gap-2" aria-hidden="true">
              <span className="w-2 h-2 rounded-full bg-rose-400/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-orange-400/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-yellow-300/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-emerald-400/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-blue-300/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-purple-300/80 animate-pulse-soft" />
              <span className="w-2 h-2 rounded-full bg-pink-400/80 animate-pulse-soft" />
            </div>
            <h2 className="font-serif type-landing-h2 text-zinc-100">Ready to test your prompts?</h2>
            <p className="type-landing-lead text-zinc-400">
              Run locally in SQLite or open the browser studio.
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
