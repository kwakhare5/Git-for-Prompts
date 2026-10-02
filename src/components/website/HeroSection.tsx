'use client';

import React from 'react';
import Link from 'next/link';
import { CliCopyButton } from './ui-tokens';

export function HeroSection() {
  return (
    <section className="pt-12 sm:pt-16 pb-8 px-4 sm:px-6 max-w-4xl mx-auto text-center font-sans">
      {/* Kicker Badge */}
      <div className="inline-flex items-center gap-2 mb-6 font-mono text-[10px] sm:text-xs font-bold tracking-wider bg-bg-card text-zinc-300 border border-zinc-800 px-3.5 py-1.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
        <span>Open-source prompt version control</span>
      </div>

      {/* Hero Title */}
      <h1 className="text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-normal text-zinc-100 leading-[1.08] mb-6 font-serif [text-wrap:balance]">
        Git for your AI prompts
      </h1>

      {/* Hero Subtitle */}
      <p className="text-base sm:text-xl text-zinc-400 max-w-2xl mx-auto mb-8 leading-relaxed font-sans">
        Save versions of your AI prompts, test changes before shipping, and roll back if something breaks. Works completely offline with your local CLI or synced to the cloud.
      </p>

      {/* Action CTAs */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-6 font-sans max-w-md sm:max-w-none mx-auto">
        <div className="w-full sm:w-auto flex justify-center">
          <CliCopyButton command="npx gitforprompts init" />
        </div>
        <Link 
          href="/dashboard"
          className="w-full sm:w-auto bg-zinc-100 hover:bg-white text-zinc-950 font-mono font-bold px-6 py-3 rounded-xl btn-interactive flex items-center justify-center gap-2 text-xs min-h-[48px] sm:min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
        >
          <span>Open cloud dashboard →</span>
        </Link>
      </div>

      {/* Micro Text */}
      <p className="text-xs text-zinc-500 font-mono tracking-wide">
        Open source • Works offline with SQLite • Your keys stay on your machine
      </p>

    </section>
  );
}
