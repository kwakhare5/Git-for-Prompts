import React from 'react';
import { GithubIcon } from './ui-tokens';

export function DeveloperFooter() {
  return (
    <footer className="border-t border-zinc-800/80 py-12 sm:py-16">
      <div className="section-shell">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-6">
          <div className="space-y-3">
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
            <p className="type-label text-zinc-500 mb-3">Project</p>
            <ul className="space-y-2 type-small text-zinc-400">
              <li className="flex items-center gap-2">
                <GithubIcon className="w-4 h-4 text-zinc-500 shrink-0" />
                <a href="https://github.com/kwakhare5/Git-for-Prompts" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">GitHub Repository</a>
              </li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">Contribute</a></li>
              <li><a href="https://github.com/kwakhare5/Git-for-Prompts/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] sm:min-h-0 hover:text-zinc-100 transition-colors">License</a></li>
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
