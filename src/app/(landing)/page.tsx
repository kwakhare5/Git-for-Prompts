import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronDown,
  Terminal,
} from 'lucide-react';
import { BentoGrid } from '@/components/website/bento-grid';
import { HeroEvalPreview } from '@/components/website/hero-eval-preview';
import { HeroLensWave } from '@/components/website/hero-lens-wave';
import { HowItWorksAnimated } from '@/components/website/how-it-works-animated';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';

export const dynamic = 'force-static';
export const metadata: Metadata = { alternates: { canonical: '/' } };

const CLI_SESSION = `$ gitforprompts diff grocer-router 8 9
- Repeating a past order ... is reorder, never add_items.

$ gitforprompts run grocer-router -v 9 -n 3
55/58 valid passed (94.8%). 2/60 errors.
Tokens 106,998 in / 16,798 out · 264.52s

$ gitforprompts compare grocer-router 8 9 -n 3
CAN'T TELL · -5.0 pts (95% CI -15.0..0.0)

$ gitforprompts judge-check grocer-router -v 9
20 labelled outputs · 100.0% agreement · kappa 1.000 · 0.0% flip
Judge tokens 12,993 in / 2,876 out`;

const FAQS = [
  {
    q: 'Who is this for?',
    a: 'Anyone building with AI prompts who wants to know for sure if an edit helped.',
  },
  {
    q: "Why does Compare sometimes say CAN'T TELL?",
    a: 'If the test set is small or the gap is close, we tell you it is a toss-up instead of guessing.',
  },
  {
    q: 'What if an AI call fails?',
    a: 'Failed calls count as errors, never silent passes. Above 10% errors, the run is marked UNRELIABLE.',
  },
  {
    q: 'Which models work?',
    a: 'Groq or OpenRouter with your API key, or Ollama locally with the CLI.',
  },
  {
    q: 'Why split tests 50/50?',
    a: 'Edit on the dev half. Keep the held-out half for one final check.',
  },
  {
    q: 'What runs locally?',
    a: 'The CLI uses local SQLite with no account needed. The web app uses Postgres and Clerk.',
  },
] as const;

export default function Home() {
  return (
    <main className="bg-bg-page text-zinc-100 overflow-x-clip">
      <section className="hero-section relative overflow-hidden border-b border-white/10">
        <HeroLensWave />
        <div className="section-shell relative z-10">
          <div className="max-w-4xl mx-auto text-center space-y-5 animate-rise-in">
            <h1 className="font-serif type-landing-display text-zinc-100">
              Stop guessing if your prompt
              <br className="hidden sm:inline" /> got better.
            </h1>

            <p className="type-landing-lead text-zinc-400 max-w-2xl mx-auto animate-rise-in-delay-1">
              Save versions, test changes, and ship the one that actually works.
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

      <section id="features" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Everything you need to ship better prompts
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Save your prompt and model settings together. Run tests more than once so you stop
              guessing if a change worked.
            </p>
          </div>

          <div className="mt-14 lg:mt-16">
            <BentoGrid />
          </div>
          <p className="type-small text-zinc-400 mt-5">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts/blob/HEAD/docs/f8-study.md"
              className="inline-flex items-center min-h-11 text-zinc-200 underline underline-offset-4 hover:text-white"
            >
              Read the Grocer study report
            </a>
          </p>
        </div>
      </section>

      <section id="how-it-works" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">How it works</h2>
          </div>

          <div className="mt-14 lg:mt-16">
            <HowItWorksAnimated />
          </div>
        </div>
      </section>

      <section id="cli" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Use the terminal or web app
            </h2>
            <p className="type-landing-lead text-zinc-400">
              Build the CLI from this repo, then run this command to start a local project.
            </p>
            <CliCopyButton command="node packages/cli/dist/index.js init" />
          </div>

          <div className="mt-14">
            <div className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card overflow-hidden min-w-0 flex flex-col">
              <div className="h-11 border-b border-white/10 bg-bg-panel px-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400/60" />
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/60" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/60" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-orange-300 shrink-0" strokeWidth={1.5} />
                    <span className="type-small font-semibold text-zinc-100">
                      Initial Grocer study
                    </span>
                  </div>
                </div>
              </div>

              <pre className="p-6 lg:p-7 font-mono text-xs sm:text-[13px] leading-relaxed text-zinc-200 overflow-x-auto flex-1">
                <code>
                  {CLI_SESSION}
                  <span
                    aria-hidden="true"
                    className="inline-block w-2 h-3.5 bg-emerald-300/80 align-middle ml-1 animate-cursor-blink"
                  />
                </code>
              </pre>
            </div>
          </div>
        </div>
      </section>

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

      <section className="py-24 lg:py-32 border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <h2 className="font-serif type-landing-h2 text-zinc-100">Ready to test your prompts?</h2>
            <p className="type-landing-lead text-zinc-400">
              Start in your terminal or open the web app.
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
