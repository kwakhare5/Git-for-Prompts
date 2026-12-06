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
      {/* Header */}
      <div className="space-y-4 border-b border-zinc-800/90 pb-8">
        <div className="inline-flex items-center gap-2 type-label text-blue-400 bg-blue-500/10 border border-blue-500/20 px-3 py-1 rounded-full">
          <span>GET IN TOUCH</span>
        </div>
        <h1 className="type-h1 text-zinc-100">
          Contact &amp; Support
        </h1>
        <p className="type-lead text-zinc-400 max-w-2xl">
          Git for Prompts is open source and built by Karan Wakhare. If you hit a bug, have a feature idea, or want to get in touch, here is where to find me.
        </p>
      </div>

      {/* Contact Channels Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono text-xs">
        {/* GitHub Issues */}
        <div className="p-6 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="type-label text-zinc-500 uppercase">Public Discussions</div>
            <h3 className="type-h3 text-zinc-100">GitHub Issues &amp; Discussions</h3>
            <p className="type-small text-zinc-400">
              For bug reports, CLI feedback, questions, and feature requests. Opening an issue on GitHub keeps discussions open and searchable for everyone.
            </p>
          </div>
          <div className="pt-2">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-bold transition-colors btn-interactive"
            >
              Open GitHub Issues →
            </a>
          </div>
        </div>

        {/* Direct Contact */}
        <div className="p-6 rounded-2xl bg-bg-card border border-zinc-800/90 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="type-label text-zinc-500 uppercase">Direct Message</div>
            <h3 className="type-h3 text-zinc-100">Karan Wakhare</h3>
            <p className="type-small text-zinc-400">
              For direct questions, feedback, or quick chats, send an email or message me on X.
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <a
              href="mailto:kwakhare5@gmail.com"
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-zinc-800 bg-bg-panel hover:bg-zinc-800 text-zinc-200 font-bold transition-colors btn-interactive"
            >
              <span>kwakhare5@gmail.com</span>
            </a>
            <a
              href="https://x.com/kwakhare5"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-zinc-800 bg-bg-panel hover:bg-zinc-800 text-zinc-200 font-bold transition-colors btn-interactive"
            >
              <span>X: @kwakhare5 →</span>
            </a>
          </div>
        </div>
      </div>

      {/* Community & FAQ */}
      <section className="space-y-4 border-t border-zinc-800/90 pt-8">
        <h2 className="type-h2 text-zinc-100">Additional Resources</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link
            href="/about"
            className="p-4 rounded-xl border border-zinc-800 bg-bg-page hover:bg-bg-panel text-zinc-300 transition-colors block"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">About Git for Prompts</h3>
            <div className="type-small text-zinc-500">Learn our story and architectural principles.</div>
          </Link>
          <Link
            href="/privacy"
            className="p-4 rounded-xl border border-zinc-800 bg-bg-page hover:bg-bg-panel text-zinc-300 transition-colors block"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">Privacy &amp; Security</h3>
            <div className="type-small text-zinc-500">Details on key custody and data isolation.</div>
          </Link>
          <Link
            href="/llms.txt"
            className="p-4 rounded-xl border border-zinc-800 bg-bg-page hover:bg-bg-panel text-zinc-300 transition-colors block"
          >
            <h3 className="type-h3 text-zinc-100 mb-1">Agent Index (llms.txt)</h3>
            <div className="type-small text-zinc-500">Machine-readable index for autonomous agents.</div>
          </Link>
        </div>
      </section>
    </PageShell>
  );
}
