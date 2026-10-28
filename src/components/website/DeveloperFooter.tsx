import React from 'react';
import Link from 'next/link';
import { GithubIcon } from './ui-tokens';

export function DeveloperFooter() {
  return (
    <footer className="border-t border-zinc-800/80 py-12 sm:py-16">
      <div className="section-shell">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8 mb-6">
          <div className="sm:col-span-2 space-y-3">
            <div className="flex items-center gap-2 text-zinc-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icon.svg" alt="Git for Prompts Logo" width={24} height={24} className="w-6 h-6 rounded-md shrink-0" />
              <span className="type-body font-semibold">Git for Prompts</span>
            </div>
            <p className="type-small text-zinc-500 max-w-xs">
              Open-source prompt version control and test runner. Immutable snapshots, local SQLite storage, and team sync.
            </p>
            <p className="type-label text-zinc-400">MIT open source license</p>
          </div>

          <div>
            <p className="type-label text-zinc-500 mb-3">Core architecture</p>
            <ul className="space-y-2 type-small text-zinc-400">
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/tree/main/packages/core" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">packages/core</a></li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/tree/main/packages/cli" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">packages/cli</a></li>
              <li><Link href="/dashboard" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Dashboard</Link></li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/blob/main/packages/core/src/bundle.ts" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Bundle schema</a></li>
            </ul>
          </div>

          <div>
            <p className="type-label text-zinc-500 mb-3">Documentation</p>
            <ul className="space-y-2 type-small text-zinc-400">
              <li><Link href="/developers" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Developer Portal &amp; API</Link></li>
              <li><Link href="/about" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">About Us</Link></li>
              <li><Link href="/contact" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Contact &amp; Support</Link></li>
              <li><Link href="/privacy" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Privacy Policy</Link></li>
              <li><a href="/llms.txt" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Agent Index (llms.txt)</a></li>
              <li><Link href="/dashboard/api-keys" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">API keys</Link></li>
            </ul>
          </div>

          <div>
            <p className="type-label text-zinc-500 mb-3">Repos &amp; community</p>
            <ul className="space-y-2 type-small text-zinc-400">
              <li className="flex items-center gap-2">
                <GithubIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                <a href="https://github.com/kwakhare5/Git-for-Prompts" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">GitHub Repository</a>
              </li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Contribute</a></li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Security &amp; License</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-zinc-800/80 pt-6 type-small text-zinc-500">
          <div>
            © 2026 Git for Prompts • Designed &amp; Built by{' '}
            <a
              href="https://github.com/kwakhare5"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-300 hover:text-zinc-100 underline decoration-zinc-700 underline-offset-4 transition-colors"
            >
              Karan Wakhare
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
