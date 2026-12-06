import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/website/PageShell';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Git for Prompts privacy policy and security commitment. Zero API key storage, local-first data custody, and cryptographic hashing.',
  alternates: {
    canonical: 'https://gitforprompts.vercel.app/privacy',
  },
};

export const dynamic = 'force-static';

export default function PrivacyPage() {
  return (
    <PageShell>
      <header className="space-y-4">
        <h1 className="type-h1 text-zinc-100">Privacy and security</h1>
        <p className="type-lead text-zinc-400 max-w-2xl">
          Git for Prompts never holds the keys to your AI infrastructure. Last updated: December 2026.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">1. Zero API key custody</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          When you run evaluations with the CLI (<code className="font-mono text-[0.9em] text-zinc-300">gitforprompts run</code>), the CLI runs on your workstation and calls the provider directly. It uses Groq or OpenRouter, with the API keys configured in your local environment variables.
        </p>
        <p className="type-body text-zinc-400 max-w-3xl">
          Your third-party LLM API keys are never transmitted to, processed by, or logged on Git for Prompts servers. They stay in your local shell session memory.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">2. Local-first SQLite repositories</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          By default, Git for Prompts creates a local <code className="font-mono text-[0.9em] text-zinc-300">.gitforprompts/</code> directory containing an embedded SQLite database. All version snapshots, commit logs, test assertions, and prompt templates are written directly to your local file system.
        </p>
        <p className="type-body text-zinc-400 max-w-3xl">
          Your local prompt repositories stay yours. You can create prompts and save versions offline, keep repositories air-gapped, or commit the <code className="font-mono text-[0.9em] text-zinc-300">.gitforprompts/</code> bundle into your own version control without interacting with our cloud infrastructure. Evaluations call the provider you configure.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">3. Cloud sync and API key storage</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          If you optionally synchronize your prompt bundles to the Git for Prompts cloud platform (<code className="font-mono text-[0.9em] text-zinc-300">gitforprompts push</code>), your prompt templates, version descriptions, and test definitions are stored in PostgreSQL and protected by Clerk authentication. Every read and write is scoped to the signed-in user&apos;s Clerk ID.
        </p>
        <p className="type-body text-zinc-400 max-w-3xl">
          When you generate a Git for Prompts API key to deliver prompts to production backend systems:
        </p>
        <ul className="type-small text-zinc-400 divide-y divide-zinc-800/90 rounded-xl border border-zinc-800/90 bg-bg-card">
          <li className="p-4">The raw plaintext API key is shown to you exactly once when you generate it.</li>
          <li className="p-4">The database stores only a non-reversible hash generated with SHA-256 (<code className="font-mono text-[0.9em] text-zinc-300">crypto.createHash(&apos;sha256&apos;)</code>).</li>
          <li className="p-4">Neither our engineers nor any automated process can reverse or recover your raw API key.</li>
        </ul>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">4. Analytics and cookies</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          We use Vercel Analytics and Speed Insights to track aggregate Core Web Vitals (FCP, LCP, CLS) and improve website performance. These analytics do not use tracking cookies, do not track you across other domains, and are configured to be privacy-preserving. Authentication session cookies are managed by Clerk with HTTP-only and SameSite flags.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">5. Data deletion and inquiries</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          You can delete a prompt repository from its dashboard page, which removes its versions and test results. To delete your account and all associated data, contact us through the contact page and we will remove it.
        </p>
        <div className="pt-2">
          <Link href="/contact" className="btn-secondary">
            Ask a privacy question
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
