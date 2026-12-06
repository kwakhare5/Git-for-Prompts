'use client';

import React from 'react';

export function BentoFeatures() {
  return (
    <>
      {/* Problem → Promise Section */}
      <section id="features" className="section-shell section-block">
        <div className="text-center">
          <p className="type-label text-zinc-500 mb-3">Why version control</p>

          <h2 className="type-h2 text-zinc-100 mb-4 [text-wrap:balance]">
            Prompts break when you treat them like raw text
          </h2>

          <p className="type-body text-zinc-400 max-w-2xl mx-auto mb-6">
            When prompts are hardcoded in application files, small edits break formatting with no way to undo bad changes. Git for Prompts gives you clear commit history, side-by-side diffs, and test suites.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
            <div className="panel p-6 space-y-3">
              <p className="type-label text-zinc-500">Without version control</p>
              <h3 className="type-h3 text-zinc-100">Hardcoded strings</h3>
              <p className="type-body text-zinc-400">
                Prompt edits pushed straight to code without test runs, schema checks, or rollback points.
              </p>
            </div>

            <div className="panel p-6 space-y-3">
              <p className="type-label text-zinc-500">With Git for Prompts</p>
              <h3 className="type-h3 text-zinc-100">Versioned prompts</h3>
              <p className="type-body text-zinc-400">
                Snapshots saving your prompt template, model choice, and output format in a local SQLite file.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Counter Bar */}
      <section className="section-shell section-block">
        <div className="panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-zinc-800/90 text-center">
          <div className="py-6">
            <div className="type-number text-2xl text-zinc-100 mb-1">Local</div>
            <div className="type-label text-zinc-400">SQLite storage</div>
          </div>
          <div className="py-6">
            <div className="type-number text-2xl text-zinc-100 mb-1">CLI + API</div>
            <div className="type-label text-zinc-400">Two interfaces</div>
          </div>
          <div className="py-6">
            <div className="type-number text-2xl text-zinc-100 mb-1">MIT</div>
            <div className="type-label text-zinc-400">Open source license</div>
          </div>
        </div>
      </section>

      {/* 3 Step Workflow */}
      <section id="workflow" className="section-shell section-block">
        <div className="text-center max-w-2xl mx-auto mb-6">
          <p className="type-label text-zinc-500 mb-3">The workflow loop</p>
          <h2 className="type-h2 text-zinc-100 mb-4 [text-wrap:balance]">
            A local-first engine for prompt engineering
          </h2>
          <p className="type-body text-zinc-400">
            From initial draft to automated evals and team sync.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="panel p-6">
            <p className="type-number text-sm text-zinc-500 mb-4">01</p>
            <h3 className="type-h3 text-zinc-100 mb-2">gitforprompts init</h3>
            <p className="type-body text-zinc-400">
              Initialize a local SQLite repository directly inside your project folder.
            </p>
          </div>

          <div className="panel p-6">
            <p className="type-number text-sm text-zinc-500 mb-4">02</p>
            <h3 className="type-h3 text-zinc-100 mb-2">gitforprompts run</h3>
            <p className="type-body text-zinc-400">
              Run local evaluations with your environment API keys against real test cases.
            </p>
          </div>

          <div className="panel p-6">
            <p className="type-number text-sm text-zinc-500 mb-4">03</p>
            <h3 className="type-h3 text-zinc-100 mb-2">gitforprompts push</h3>
            <p className="type-body text-zinc-400">
              Sync approved versions to the team dashboard or deploy over the REST API.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
