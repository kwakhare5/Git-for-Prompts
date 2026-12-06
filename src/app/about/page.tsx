import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/website/PageShell';

export const metadata: Metadata = {
  title: 'About Git for Prompts',
  description: 'Learn about Git for Prompts, the open-source, local-first prompt package manager and version control system for AI engineering.',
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
          Treating prompts like production code, with immutable commit history, automated evaluations, and local-first developer tooling.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">Our mission</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          Prompts govern how production applications behave, but engineering teams still manage them as raw strings scattered across codebases. When a prompt change breaks output schemas, there is rarely a commit log showing what changed, why, or how to roll back.
        </p>
        <p className="type-body text-zinc-400 max-w-3xl">
          Git for Prompts brings the discipline of code versioning to prompts: immutable commits, visual diffs, automated regression tests, and local storage with no lock-in.
        </p>
      </section>

      <section className="space-y-6">
        <h2 className="type-h2 text-zinc-100">Architecture and design principles</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Local-first engineering</h3>
            <p className="type-small text-zinc-400">
              The CLI operates on a local SQLite database directly inside your project (<code className="font-mono text-[0.9em] text-zinc-300">.gitforprompts/</code>). You can create prompts and commit snapshots offline; evaluations call the provider you configure.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Transactional concurrency</h3>
            <p className="type-small text-zinc-400">
              When syncing prompt versions across teams, cloud mutations use database transaction locks so version numbers never collide or overwrite existing history.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Zero key custody</h3>
            <p className="type-small text-zinc-400">
              Your LLM API keys belong to you. Local evaluations use your workstation environment variables. Cloud API keys are stored solely as SHA-256 hashes for authenticated prompt delivery.
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2">
            <h3 className="type-h3 text-zinc-100">Agent readiness</h3>
            <p className="type-small text-zinc-400">
              Built for both human developers and autonomous coding agents: Model Context Protocol (MCP) support, structured schemas, standard llms.txt endpoints, and spec-compliant Markdown content negotiation.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">Open source</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          Git for Prompts is fully open source under the MIT license. Contributions from developers, researchers, and AI engineers are welcome.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a
            href="https://github.com/kwakhare5/Git-for-Prompts"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary"
          >
            View GitHub repository
          </a>
          <Link href="/contact" className="btn-secondary">
            Contact Karan
          </Link>
          <Link href="/privacy" className="btn-secondary">
            Privacy policy
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
