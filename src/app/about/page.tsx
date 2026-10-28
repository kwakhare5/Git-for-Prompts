import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/website/PageShell';

export const metadata: Metadata = {
  title: 'About',
  description: 'A portfolio project by Karan Wakhare exploring version control, diffing, and automated testing for AI prompts.',
  alternates: {
    canonical: 'https://gitforprompts.vercel.app/about',
  },
};

export const dynamic = 'force-static';

export default function AboutPage() {
  return (
    <PageShell>
      <header className="space-y-4">
        <h1 className="type-h1 text-zinc-100">
          Version control built for AI engineering
        </h1>
        <p className="type-lead text-zinc-400 max-w-2xl">
          A portfolio project by Karan Wakhare exploring what Git-like discipline looks like for prompts: immutable history, visual diffs, and automated regression tests.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">Why I built it</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          Prompts govern how production applications behave, but they are still managed as raw strings scattered across codebases. When a prompt change breaks an output schema, there is rarely a commit log showing what changed, why, or how to roll back.
        </p>
        <p className="type-body text-zinc-400 max-w-3xl">
          Git for Prompts treats prompts like code: every save is an immutable version snapshot, every change has a diff, and every candidate change can run against a test suite before it ships.
        </p>
      </section>

      <section className="space-y-6">
        <h2 className="type-h2 text-zinc-100">Engineering highlights</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Immutable versioning under concurrency</h3>
            <p className="type-small text-zinc-400">
              Version inserts run inside a transaction guarded by a PostgreSQL advisory lock, so concurrent pushes never collide or overwrite history.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Local-first CLI</h3>
            <p className="type-small text-zinc-400">
              The CLI keeps history in a local SQLite database inside your project (<code className="font-mono text-[0.9em] text-zinc-300">.gitforprompts/</code>), so commits work offline and sync to the cloud when authenticated.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Automated prompt evaluations</h3>
            <p className="type-small text-zinc-400">
              Test cases run against a version with pass rates recorded per run, turning prompt changes into measurable regressions instead of guesswork.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Zero key custody</h3>
            <p className="type-small text-zinc-400">
              Local evaluations use your workstation environment variables. Cloud API keys are stored solely as SHA-256 hashes, and user webhooks route through SSRF validation.
            </p>
          </div>
        </div>
        <p className="type-small text-zinc-500">
          Stack: Next.js App Router, React, TypeScript, Tailwind CSS, Monaco Editor, Drizzle ORM on PostgreSQL, Clerk auth, Upstash rate limiting, Vitest and Playwright.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">Source and demo</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          The full source is open under the MIT license, and a demo deployment runs on Vercel. The dashboard uses a Clerk development instance, so it is a sandbox rather than a production service.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href="https://github.com/kwakhare5/Git-for-Prompts"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            View GitHub repository
          </a>
          <Link href="/dashboard" className="btn-primary">
            Open the studio demo
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
