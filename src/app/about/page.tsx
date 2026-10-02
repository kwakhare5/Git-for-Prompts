import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeveloperFooter } from '@/components/website/DeveloperFooter';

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
    <div className="min-h-screen flex flex-col justify-between bg-bg-page text-zinc-100 font-sans">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 font-sans w-full flex-1">
      <div className="space-y-12">
        {/* Header */}
        <div className="space-y-4 border-b border-zinc-800/90 pb-8">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 rounded-full">
            <span>ABOUT GIT FOR PROMPTS</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-serif font-semibold text-zinc-100 tracking-normal">
            Version control built for AI engineering
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-2xl font-sans">
            Treating prompts like production code with immutable commit history, automated evaluations, and local-first developer tooling.
          </p>
        </div>

        {/* Mission & Background */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-100 font-mono">Our mission</h2>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
            Prompts govern production application behavior, but engineering teams still manage them as raw strings scattered across codebases. When a prompt change breaks output schemas or causes regressions, there is rarely a commit log showing what changed, why, or how to roll back.
          </p>
          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
            Git for Prompts brings the discipline of code versioning to prompts: immutable commits, visual diffs, automated regression tests, and zero lock-in local storage.
          </p>
        </section>

        {/* Core Architecture */}
        <section className="space-y-6">
          <h2 className="text-xl sm:text-2xl font-bold text-zinc-100 font-mono">Architecture and design principles</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-mono text-xs">
            <div className="p-5 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-2">
              <h3 className="font-bold text-zinc-200 text-sm">1. Local-first engineering</h3>
              <p className="text-zinc-400 font-sans leading-relaxed">
                The CLI operates on a local SQLite database directly inside your project (.gitforprompts/). You can create prompts and commit snapshots offline; evaluations call the provider you configure.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-2">
              <h3 className="font-bold text-zinc-200 text-sm">2. Transactional concurrency</h3>
              <p className="text-zinc-400 font-sans leading-relaxed">
                When syncing prompt versions across teams, cloud mutations use database transaction locks to guarantee version numbers never collide or overwrite existing history.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-2">
              <h3 className="font-bold text-zinc-200 text-sm">3. Zero key custody</h3>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Your LLM API keys belong to you. Local evaluations use your workstation environment variables. Cloud API keys are stored solely as SHA-256 hashes for authenticated prompt delivery.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-2">
              <h3 className="font-bold text-zinc-200 text-sm">4. Autonomous agent readiness</h3>
              <p className="text-zinc-400 font-sans leading-relaxed">
                Engineered for both human developers and autonomous coding agents. Features full support for the Model Context Protocol (MCP), structured schemas, standard llms.txt endpoints, and spec-compliant Markdown content negotiation.
              </p>
            </div>
          </div>
        </section>

        {/* Open Source & Links */}
        <section className="space-y-4 border-t border-zinc-800/90 pt-8">
          <h2 className="text-xl font-bold text-zinc-100 font-mono">100% open source</h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Git for Prompts is fully open-source under the MIT license. We welcome contributions from developers, researchers, and AI engineers across the world.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2 font-mono text-xs">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-bold transition-colors inline-flex items-center"
            >
              View GitHub Repository →
            </a>
            <Link
              href="/contact"
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-zinc-800 bg-bg-card hover:bg-bg-panel text-zinc-300 transition-colors inline-flex items-center"
            >
              Contact Karan
            </Link>
            <Link
              href="/privacy"
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-zinc-800 bg-bg-card hover:bg-bg-panel text-zinc-300 transition-colors inline-flex items-center"
            >
              Privacy Policy
            </Link>
          </div>
        </section>
      </div>
    </main>
    <DeveloperFooter />
  </div>
  );
}
