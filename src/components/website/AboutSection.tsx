'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GithubIcon } from './ui-tokens';

export function AboutSection() {
  return (
    <section id="about" className="px-4 sm:px-6 max-w-6xl mx-auto mb-16 sm:mb-28 font-sans">
      {/* Section Header */}
      <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-16">
        <span className="text-[10px] sm:text-xs font-mono font-bold tracking-widest text-emerald-300 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20 uppercase inline-block mb-3 sm:mb-4">
          About Git for Prompts
        </span>
        <h2 className="text-2xl sm:text-4xl md:text-5xl font-semibold tracking-normal text-zinc-100 font-serif mb-3 sm:mb-4 [text-wrap:balance]">
          Version control built for AI engineering
        </h2>
        <p className="text-zinc-400 text-xs sm:text-base leading-relaxed font-sans">
          Prompts control how AI apps behave, but most teams still keep them scattered across code files. Git for Prompts brings git-like version control to your prompts: clean version history, side-by-side diffs, automated testing, and local storage.
        </p>
      </div>

      {/* Open Source & Deep Documentation Banner */}
      <div className="bg-bg-card border border-zinc-800/90 rounded-2xl p-5 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6">
        <div className="space-y-1 sm:space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-[11px] font-mono font-bold tracking-wider text-emerald-300 uppercase">
              100% open source &bull; MIT license
            </span>
          </div>
          <p className="text-zinc-300 text-xs sm:text-sm font-sans">
            Built in public. We welcome contributions from developers, researchers, and AI engineers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono text-xs shrink-0 w-full sm:w-auto">
          <a
            href="https://github.com/kwakhare5/Git-for-Prompts"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-white text-zinc-950 font-bold transition-colors btn-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            <GithubIcon className="w-3.5 h-3.5" />
            <span>GitHub</span>
          </a>
          <Link
            href="/about"
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-800 bg-bg-panel hover:bg-zinc-800 text-zinc-300 transition-colors btn-interactive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            <span>Full Story</span>
            <ArrowRight className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </section>
  );
}
