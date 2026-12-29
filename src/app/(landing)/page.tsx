import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronDown, Terminal } from 'lucide-react';
import { BentoGrid } from '@/components/website/bento-grid';
import { HeroEvalPreview } from '@/components/website/hero-eval-preview';
import { HowItWorksAnimated } from '@/components/website/how-it-works-animated';
import { CliCopyButton, GithubIcon } from '@/components/website/ui-tokens';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';

export const dynamic = 'force-static';
export const metadata: Metadata = { alternates: { canonical: '/' } };

const CLI_SESSION = `$ gitforprompts diff grocer-router 11 12
grocer-router (v11 to v12)

1 field changed

[MODIFIED] systemPrompt
  ... {+Never infer quantity from pack sizes or titles (e.g. "500ml", "1L", "pack of 4", "6 eggs"). Leave quantity as null unless the user explicitly asks to add multiple units.+} ...`;

const FAQS = [
  {
    q: 'Who is this for?',
    a: 'Anyone editing AI prompts who wants test results before shipping a change.',
  },
  {
    q: "Why does Compare say Can't tell?",
    a: 'When the gap is small or the test set is short, the tool refuses to guess.',
  },
  {
    q: 'What is a Judge check?',
    a: 'You mark saved outputs pass or fail. The tool checks how often the AI grader agrees with you and whether swapping text order changes its grade.',
  },
  {
    q: 'What runs locally?',
    a: 'The CLI runs locally from this repo with SQLite and no account. The web app uses Postgres and Clerk.',
  },
] as const;

export default function Home() {
  return (
    <main className="bg-bg-page text-zinc-100 overflow-x-clip">
      <section className="hero-section relative overflow-hidden border-b border-white/10">
        <div className="section-shell relative z-10">
          <div className="max-w-4xl mx-auto text-center space-y-4">
            <h1 className="font-serif type-landing-display text-zinc-100">
              Version control for AI prompts.
            </h1>

            <p className="type-landing-lead text-zinc-400 max-w-2xl mx-auto">
              Save prompt versions, repeat tests, compare changes, and find what broke.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
                Open studio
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

          <div id="studio-preview" className="hero-preview-gap max-w-5xl mx-auto">
            <HeroEvalPreview />
          </div>
        </div>
      </section>

      <section id="features" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl">
            <h2 className="font-serif type-landing-h2 text-zinc-100">What it does</h2>
          </div>

          <div className="mt-10">
            <BentoGrid />
          </div>
        </div>
      </section>

      <section id="how-it-works" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <HowItWorksAnimated />
        </div>
      </section>

      <section id="cli" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="max-w-2xl mx-auto text-center space-y-4">
            <h2 className="font-serif type-landing-h2 text-zinc-100">Local CLI</h2>
            <p className="type-small text-zinc-400">
              Runs locally from this repo with SQLite. No account needed.
            </p>
            <div className="flex justify-center">
              <CliCopyButton command="gitforprompts diff grocer-router 11 12" />
            </div>
          </div>

          <div className="mt-10 max-w-3xl mx-auto">
            <div className="rounded-2xl border border-white/10 bg-bg-card overflow-hidden min-w-0 flex flex-col">
              <div className="h-11 border-b border-white/10 bg-bg-panel px-4 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-orange-300 shrink-0" strokeWidth={1.5} />
                  <span className="type-small font-semibold text-zinc-100">CLI</span>
                </div>
                <span className="text-xs text-zinc-500">Example diff</span>
              </div>

              <pre className="p-6 font-mono text-xs sm:text-[13px] leading-relaxed text-zinc-200 overflow-x-auto whitespace-pre-wrap break-words">
                <code>{CLI_SESSION}</code>
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="landing-section border-b border-white/10">
        <div className="section-shell">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-4 lg:sticky lg:top-24">
              <h2 className="font-serif type-landing-h2 text-zinc-100">Questions</h2>
            </div>

            <div className="lg:col-span-8 divide-y divide-white/10 border-t border-b border-white/10">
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

      <section className="py-20 lg:py-24 border-b border-white/10">
        <div className="section-shell flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <p className="type-landing-lead text-zinc-300">
            Open the web studio or run the CLI from this repository.
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link href="/dashboard" className="btn-primary btn-interactive !min-h-11 !px-6">
              Open studio
            </Link>
            <a
              href="https://github.com/kwakhare5/git-for-prompts"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary tab-interactive !min-h-11 !px-5"
            >
              <GithubIcon className="w-4 h-4 text-zinc-300 shrink-0" />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </section>

      <footer className="bg-bg-page py-10">
        <div className="section-shell flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 type-small">
            <span className="font-semibold text-zinc-100">Git for Prompts</span>
            <span className="text-zinc-600">·</span>
            <a
              href="https://github.com/kwakhare5"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-zinc-100 underline-offset-4 hover:underline min-h-11 sm:min-h-8 inline-flex items-center transition-colors"
            >
              Karan Wakhare
            </a>
            <span className="text-zinc-600">·</span>
            <span className="text-zinc-400">MIT License</span>
          </div>

          <a
            href="https://github.com/kwakhare5/git-for-prompts"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100 type-small min-h-11 sm:min-h-8 transition-colors"
          >
            <GithubIcon className="w-4 h-4 shrink-0" />
            <span>Source on GitHub</span>
          </a>
        </div>
      </footer>
    </main>
  );
}
