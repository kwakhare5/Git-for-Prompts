'use client';

import React from 'react';
import Link from 'next/link';
import { TerminalIcon, CheckIcon } from './ui-tokens';

export function PromptStudioShowcase() {
  return (
    <section className="section-shell section-block">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Content */}
        <div className="lg:col-span-5">
          <p className="type-label text-zinc-500 mb-3">Prompt evaluation suite</p>
          <h2 className="type-h2 text-zinc-100 mb-4 [text-wrap:balance]">
            Test and evaluate prompt bundles before pushing
          </h2>
          <p className="type-body text-zinc-400 mb-6">
            Run test cases against Groq, with OpenRouter as the fallback. Validate variable interpolation and strict Zod JSON output schemas.
          </p>

          <ul className="space-y-3 mb-6">
            <li className="flex items-center gap-2 type-small text-zinc-300">
              <CheckIcon className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>Groq execution with OpenRouter fallback</span>
            </li>
            <li className="flex items-center gap-2 type-small text-zinc-300">
              <CheckIcon className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>Strict Zod output validation</span>
            </li>
            <li className="flex items-center gap-2 type-small text-zinc-300">
              <CheckIcon className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>Variable interpolation ({`"{{name}}"`})</span>
            </li>
            <li className="flex items-center gap-2 type-small text-zinc-300">
              <CheckIcon className="w-4 h-4 text-zinc-500 shrink-0" />
              <span>Your provider keys stay in your environment</span>
            </li>
          </ul>

          <Link
            href="/dashboard"
            className="btn-primary w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            Open dashboard
          </Link>
        </div>

        {/* Right Terminal Replica */}
        <div className="lg:col-span-7 panel p-3 sm:p-4">
          <div className="bg-bg-page rounded-lg border border-zinc-800 overflow-hidden text-xs font-mono">
            {/* Header */}
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-3 font-semibold text-zinc-200">
              <div className="flex items-center gap-2 min-w-0">
                <TerminalIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                <span className="truncate">gitforprompts run security-audit</span>
              </div>
              <span className="font-sans type-label text-zinc-500 bg-bg-panel px-2 py-0.5 rounded-md border border-zinc-800 shrink-0">
                Sample run
              </span>
            </div>

            {/* Test Cases */}
            <div className="divide-y divide-zinc-800">
              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-100 flex items-center gap-2 truncate">
                    <span className="text-emerald-400 shrink-0">✓</span>
                    <span className="truncate">test-case-security-audit</span>
                  </div>
                  <p className="text-zinc-500 mt-0.5 truncate">Input: SQL Injection payload</p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-100 flex items-center gap-2 truncate">
                    <span className="text-emerald-400 shrink-0">✓</span>
                    <span className="truncate">test-case-json-schema-match</span>
                  </div>
                  <p className="text-zinc-500 mt-0.5 truncate">Zod validation: Object schema verified</p>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-zinc-100 flex items-center gap-2 truncate">
                    <span className="text-emerald-400 shrink-0">✓</span>
                    <span className="truncate">test-case-variable-interpolation</span>
                  </div>
                  <p className="text-zinc-500 mt-0.5 truncate">Interpolated {`"{{codeSnippet}}"`} successfully</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
