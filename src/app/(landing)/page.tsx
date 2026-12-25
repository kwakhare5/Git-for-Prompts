import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ChevronDown, Terminal } from 'lucide-react';
import { BentoGrid } from '@/components/website/bento-grid';
import { HeroEvalPreview } from '@/components/website/hero-eval-preview';
import { HeroLensWave } from '@/components/website/hero-lens-wave';
import { HowItWorksAnimated } from '@/components/website/how-it-works-animated';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';

export const dynamic = 'force-static';
export const metadata: Metadata = { alternates: { canonical: '/' } };

const CLI_SESSION = `$ gitforprompts diff grocer-router 11 12
+ Never infer quantity from pack sizes (500ml, 1L, pack of 4).

$ gitforprompts history grocer-router
12 real versions (v01-0ed6eab..v12-2f543f4) · 36 holdout cases

$ # Latest recorded live Groq eval (D:\\Swiggy/docs/test-log.md)
35/36 passed (97.2%) · 0 write leaks · 0 provider errors`;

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
    q: 'Which models work?',
    a: 'Groq or OpenRouter with your API key, or Ollama locally with the CLI.',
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
          <div className="max-w-4xl mx-auto text-center space-y-4 animate-rise-in">
            <h1 className="font-serif type-landing-display text-zinc-100">
              Version control for AI prompts.
            </h1>

            <p className="type-landing-lead text-zinc-400 max-w-2xl mx-auto animate-rise-in-delay-1">
              Edit, test, compare, and find the exact change that broke it.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 animate-rise-in-delay-2">
              <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
                <span>Open studio</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <a
                href={CLI_QUICKSTART_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary tab-interactive !min-h-11 !px-5"
              >
                CLI setup
              </a>
            </div>
          </div>

          <div
            id="studio-preview"
            className="hero-preview-gap max-w-5xl mx-auto animate-rise-in-delay-2"
          >
            <HeroEvalPreview />
          </div>
        </div>
      </section>

      <section id="features" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Everything you need, nothing extra.
            </h2>
          </div>

          <div className="mt-12">
            <BentoGrid />
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="font-serif type-landing-h2 text-zinc-100">How it works</h2>
          </div>

          <div className="mt-12">
            <HowItWorksAnimated />
          </div>
        </div>
      </section>

      <section id="cli" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">
              Use the terminal or web app
            </h2>
            <div className="flex justify-center">
              <CliCopyButton command="node packages/cli/dist/index.js init" />
            </div>
          </div>

          <div className="mt-10 max-w-3xl mx-auto">
            <div className="rounded-2xl border border-white/10 hover:border-white/20 transition-colors bg-bg-card overflow-hidden min-w-0 flex flex-col">
              <div className="h-11 border-b border-white/10 bg-bg-panel px-4 flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-yellow-400/60" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/60" />
                </div>
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-orange-300 shrink-0" strokeWidth={1.5} />
                  <span className="type-small font-semibold text-zinc-100">CLI</span>
                </div>
              </div>

              <pre className="p-6 font-mono text-xs sm:text-[13px] leading-relaxed text-zinc-200 overflow-x-auto">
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
            <div className="lg:sticky lg:top-24">
              <h2 className="font-serif type-landing-h2 text-zinc-100">Questions</h2>
            </div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {FAQS.map((item) => (
                <details key={item.q} className="group">
                  <summary className="list-none cursor-pointer py-5 min-h-14 flex items-center justify-between gap-6 text-[17px] font-medium text-zinc-100 hover:text-white leading-snug">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="w-5 h-5 text-zinc-400 shrink-0 transition-transform duration-200 group-open:rotate-180"
                      strokeWidth={1.5}
                    />
                  </summary>
                  <p className="pb-5 text-[15px] text-zinc-400 leading-relaxed pr-8">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 lg:py-28 border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center space-y-6">
            <h2 className="font-serif type-landing-h2 text-zinc-100">Ready to test your prompts?</h2>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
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
