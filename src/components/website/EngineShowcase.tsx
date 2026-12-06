'use client';

import React from 'react';

export function EngineShowcase() {
  return (
    <>
      {/* CLI Command Showcase */}
      <section id="cli" className="section-shell section-block">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6">
            <p className="type-label text-zinc-500 mb-3">Command line interface</p>
            <h2 className="type-h2 text-zinc-100 mb-4 [text-wrap:balance]">
              Control your prompts directly from your terminal
            </h2>
            <p className="type-body text-zinc-400 mb-6">
              Run evaluations, inspect diffs, and push approved prompt versions directly from your terminal. Pure TypeScript shared between the CLI and web dashboard.
            </p>
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts#readme"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              Explore CLI docs
            </a>
          </div>

          <div className="lg:col-span-6 panel p-4 sm:p-6 font-mono text-xs text-zinc-300 overflow-hidden">
            <p className="pb-3 mb-4 border-b border-zinc-800 text-zinc-500">
              zsh — gitforprompts diff
            </p>

            <p className="text-zinc-200 mb-2 truncate">$ gitforprompts diff security-audit 1 2</p>
            <div className="space-y-1 bg-bg-panel p-3 rounded-md border border-zinc-800 leading-relaxed overflow-x-auto">
              <p className="text-zinc-500 truncate">--- security-audit v1 (2026-08-06)</p>
              <p className="text-zinc-500 truncate">+++ security-audit v2 (2026-08-07)</p>
              <p className="text-rose-300 bg-rose-500/10 p-0.5 rounded-sm whitespace-nowrap">- systemPrompt: &quot;You are a helper.&quot;</p>
              <p className="text-emerald-300 bg-emerald-500/10 p-0.5 rounded-sm whitespace-nowrap">+ systemPrompt: &quot;You are a strict code reviewer.&quot;</p>
              <p className="text-emerald-300 bg-emerald-500/10 p-0.5 rounded-sm whitespace-nowrap">+ tools: [&quot;run_static_analysis&quot;, &quot;lint_check&quot;]</p>
            </div>
          </div>
        </div>
      </section>

      {/* Maintainer Note */}
      <section className="section-shell section-block text-center">
        <div className="max-w-2xl mx-auto">
          <p className="type-lead text-zinc-100 mb-4 [text-wrap:balance]">
            The rule behind the tool: treat prompts like production code. Version them, diff them, and test them in your terminal before they ship.
          </p>
          <p className="type-label text-zinc-500">Karan Wakhare, maintainer</p>
        </div>
      </section>
    </>
  );
}
