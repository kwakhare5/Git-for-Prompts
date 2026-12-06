import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/website/PageShell';

export const metadata: Metadata = {
  title: 'Contact Git for Prompts',
  description: 'Get in touch with the Git for Prompts core maintainers, report bugs, ask security questions, or contribute.',
  alternates: {
    canonical: 'https://gitforprompts.vercel.app/contact',
  },
};

export const dynamic = 'force-static';

export default function ContactPage() {
  return (
    <PageShell>
      <header className="space-y-4">
        <h1 className="type-h1 text-zinc-100">Contact and support</h1>
        <p className="type-lead text-zinc-400 max-w-2xl">
          Git for Prompts is open source and built by Karan Wakhare. If you hit a bug or have a feature idea, here is where to find me.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between gap-5 rounded-xl border border-zinc-800/90 bg-bg-card p-6">
          <div className="space-y-3">
            <p className="type-label text-zinc-500">Public discussions</p>
            <h2 className="type-h3 text-zinc-100">GitHub issues and discussions</h2>
            <p className="type-small text-zinc-400">
              For bug reports, CLI feedback, questions, and feature requests. Opening an issue on GitHub keeps the discussion open and searchable for everyone.
            </p>
          </div>
          <div>
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              Open GitHub issues
            </a>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-5 rounded-xl border border-zinc-800/90 bg-bg-card p-6">
          <div className="space-y-3">
            <p className="type-label text-zinc-500">Direct message</p>
            <h2 className="type-h3 text-zinc-100">Karan Wakhare</h2>
            <p className="type-small text-zinc-400">
              For direct questions, feedback, or a quick chat, send an email or message me on X.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href="mailto:kwakhare5@gmail.com" className="btn-secondary">
              kwakhare5@gmail.com
            </a>
            <a
              href="https://x.com/kwakhare5"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              X: @kwakhare5
            </a>
          </div>
        </div>
      </div>

      <section className="space-y-6">
        <h2 className="type-h2 text-zinc-100">Related pages</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Link
            href="/about"
            className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 transition-colors hover:border-zinc-700"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">About Git for Prompts</h3>
            <p className="type-small text-zinc-500">Our story and architectural principles.</p>
          </Link>
          <Link
            href="/privacy"
            className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 transition-colors hover:border-zinc-700"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">Privacy and security</h3>
            <p className="type-small text-zinc-500">How keys and data are handled.</p>
          </Link>
          <Link
            href="/llms.txt"
            className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 transition-colors hover:border-zinc-700"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">Agent index (llms.txt)</h3>
            <p className="type-small text-zinc-500">Machine-readable index for autonomous agents.</p>
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
