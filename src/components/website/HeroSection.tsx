'use client';

import React from 'react';
import Link from 'next/link';
import { CliCopyButton } from './ui-tokens';

export function HeroSection() {
  return (
    <section className="pt-12 sm:pt-16 pb-8 px-4 sm:px-6 max-w-4xl mx-auto text-center font-sans">
      {/* Kicker */}
      <p className="type-label text-zinc-500 mb-6 inline-flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
        <span>Open-source prompt version control</span>
      </p>

      {/* Hero Title */}
      <h1 className="type-display text-zinc-100 mb-6 [text-wrap:balance]">
        Git for your AI prompts
      </h1>

      {/* Hero Subtitle */}
      <p className="type-lead text-zinc-400 max-w-2xl mx-auto mb-8">
        Save versions of your AI prompts, test changes before shipping, and roll back if something breaks. Run it locally with the CLI, then sync to the cloud when you are ready.
      </p>

      {/* Action CTAs */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-6 max-w-md sm:max-w-none mx-auto">
        <CliCopyButton command="npx gitforprompts init" />
        <Link
          href="/dashboard"
          className="btn-primary w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
        >
          <span>Open dashboard →</span>
        </Link>
      </div>

      {/* Micro Text */}
      <p className="type-small text-zinc-500">
        Open source · Local SQLite storage · Your keys stay on your machine
      </p>

    </section>
  );
}
