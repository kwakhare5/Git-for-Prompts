'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Minus } from 'lucide-react';
import { DeveloperFooter } from './DeveloperFooter';

export function FaqFooter() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const faqs = [
    {
      q: 'Does Git for Prompts store my LLM API keys?',
      a: 'No. Local evaluations use your local environment variables. The cloud platform stores only hashed Git for Prompts API keys, never LLM provider keys.'
    },
    {
      q: 'How does local-first SQLite versioning work?',
      a: 'The CLI uses a lightweight SQLite database stored directly inside your project folder (.gitforprompts/). Saving a version never touches the internet.'
    },
    {
      q: 'What is a Prompt Bundle?',
      a: 'A prompt bundle packages your prompt template with its model settings (provider, temperature, max tokens), tools, and structured output schema into a single versioned unit.'
    },
    {
      q: 'How do concurrent pushes handle version collisions?',
      a: 'Cloud sync uses transaction locks to guarantee version numbers never collide or overwrite existing history, even when multiple team members push at the same time.'
    },
    {
      q: 'Can I migrate my existing raw prompt strings to Git for Prompts?',
      a: 'Create a local repository with `gitforprompts init`, then add a prompt with `gitforprompts add <name> "<template>"`. Existing prompt text can be pasted into the template.'
    }
  ];

  return (
    <>
      {/* FAQ Accordion */}
      <section id="faq" className="section-shell section-block">
        <div className="text-center mb-6">
          <h2 className="type-h2 text-zinc-100 mb-2 [text-wrap:balance]">Developer FAQ</h2>
          <p className="type-small text-zinc-500">Everything you need to know about Git for Prompts.</p>
        </div>

        <div className="max-w-2xl mx-auto border-t border-zinc-800/90">
          {faqs.map((faq, idx) => (
            <div
              key={idx}
              role="button"
              tabIndex={0}
              aria-expanded={openFaq === idx}
              onClick={() => toggleFaq(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleFaq(idx);
                }
              }}
              className="border-b border-zinc-800/90 py-4 min-h-[44px] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="type-body font-semibold text-zinc-100">{faq.q}</span>
                {openFaq === idx ? (
                  <Minus className="w-4 h-4 text-zinc-500 shrink-0" strokeWidth={1.5} />
                ) : (
                  <Plus className="w-4 h-4 text-zinc-500 shrink-0" strokeWidth={1.5} />
                )}
              </div>
              {openFaq === idx && (
                <p className="type-body mt-3 text-zinc-400">
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="section-shell section-block text-center">
        <h2 className="type-h2 text-zinc-100 mb-3 [text-wrap:balance]">
          Start versioning your prompts locally
        </h2>
        <p className="type-body text-zinc-400 max-w-md mx-auto mb-6">
          Run <code className="font-mono text-zinc-200">npx gitforprompts init</code> in your project folder for full history, local SQLite storage, and no server.
        </p>
        <Link
          href="/dashboard"
          className="btn-primary w-full sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
        >
          Open dashboard
        </Link>
      </section>

      {/* Full Dark Developer Footer */}
      <DeveloperFooter />
    </>
  );
}
