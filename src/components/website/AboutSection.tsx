'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GithubIcon } from './ui-tokens';

export function AboutSection() {
  return (
    <section id="about" className="section-shell section-block">
      {/* Section Header */}
      <div className="text-center max-w-2xl mx-auto mb-6">
        <p className="type-label text-zinc-500 mb-3">About Git for Prompts</p>
        <h2 className="type-h2 text-zinc-100 mb-4 [text-wrap:balance]">
          Version control built for AI engineering
        </h2>
        <p className="type-body text-zinc-400">
          Prompts control how AI apps behave, but most teams still keep them scattered across code files. Git for Prompts brings git-like version control to your prompts: clean version history, side-by-side diffs, automated testing, and local storage.
        </p>
      </div>

      {/* Open Source Banner */}
      <div className="panel p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <p className="type-label text-emerald-300">100% open source · MIT license</p>
          <p className="type-small text-zinc-400">
            Built in public. Contributions are welcome.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 w-full sm:w-auto">
          <a
            href="https://github.com/kwakhare5/Git-for-Prompts"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            <GithubIcon className="w-4 h-4" />
            <span>GitHub</span>
          </a>
          <Link
            href="/about"
            className="btn-secondary flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            <span>Full Story</span>
            <ArrowRight className="w-4 h-4 text-zinc-400" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </section>
  );
}
