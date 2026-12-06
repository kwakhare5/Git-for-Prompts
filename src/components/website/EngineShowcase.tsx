'use client';

import React from 'react';

export function EngineShowcase() {
  return (
    <>
      {/* CLI Command Showcase */}
      <section id="cli" className="px-4 sm:px-6 max-w-5xl mx-auto mb-16 sm:mb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          
          <div className="lg:col-span-6">
            <span className="text-[10px] sm:text-xs font-mono font-bold tracking-widest text-zinc-500 uppercase block mb-2 sm:mb-3">COMMAND LINE INTERFACE</span>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-normal text-zinc-100 font-serif mb-3 sm:mb-4 leading-tight">
              Control your prompts directly from your terminal
            </h2>
            <p className="text-zinc-400 text-xs sm:text-base mb-5 sm:mb-6 leading-relaxed font-sans">
              Run evaluations, inspect diffs, and push approved prompt versions directly from your terminal. Pure TypeScript shared between the CLI and web dashboard.
            </p>
            <a href="https://github.com/kwakhare5/Git-for-Prompts#readme" target="_blank" rel="noopener noreferrer" className="w-full sm:w-auto inline-flex items-center justify-center bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-mono font-bold px-5 py-2.5 rounded-xl shadow-xs btn-interactive">
              Explore CLI Docs →
            </a>
          </div>

          <div className="lg:col-span-6 bg-bg-card rounded-2xl border border-zinc-800/90 p-4 sm:p-6 font-mono text-xs text-zinc-300 overflow-hidden">
            <div className="flex items-center gap-2 pb-3 mb-3 sm:mb-4 border-b border-zinc-800 text-zinc-500">
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500"></span>
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-amber-500"></span>
              <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-emerald-500"></span>
              <span className="ml-auto text-[10px]">zsh — gitforprompts diff</span>
            </div>

            <p className="text-emerald-300 font-bold mb-2 text-[11px] sm:text-xs truncate">$ gitforprompts diff security-audit 1 2</p>
            <div className="space-y-1 bg-bg-panel p-3 rounded border border-zinc-800 text-[10px] sm:text-[11px] leading-relaxed overflow-x-auto">
              <p className="text-zinc-400 truncate">--- security-audit v1 (2026-08-06)</p>
              <p className="text-zinc-400 truncate">+++ security-audit v2 (2026-08-07)</p>
              <p className="text-rose-300 bg-rose-500/10 p-0.5 rounded whitespace-nowrap">- systemPrompt: &quot;You are a helper.&quot;</p>
              <p className="text-emerald-300 bg-emerald-500/10 p-0.5 rounded whitespace-nowrap">+ systemPrompt: &quot;You are a strict code reviewer.&quot;</p>
              <p className="text-emerald-300 bg-emerald-500/10 p-0.5 rounded whitespace-nowrap">+ tools: [&quot;run_static_analysis&quot;, &quot;lint_check&quot;]</p>
            </div>
          </div>

        </div>
      </section>

      {/* Maintainer Note */}
      <section className="px-4 sm:px-6 max-w-3xl mx-auto mb-16 sm:mb-28 text-center font-sans">
        <p className="text-xl sm:text-2xl md:text-3xl font-serif font-semibold tracking-normal text-zinc-100 leading-snug sm:leading-tight mb-4 [text-wrap:balance]">
          The rule behind the tool: treat prompts like production code. Version them, diff them, and test them in your terminal before they ship.
        </p>
        <p className="text-[11px] sm:text-xs font-mono text-zinc-500">Karan Wakhare, maintainer</p>
      </section>
    </>
  );
}
