import React from 'react';
import Link from 'next/link';

export const dynamic = 'force-static';

export default function RootNotFound() {
  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 sm:px-6 py-16 font-sans">
      <div className="max-w-md w-full p-8 rounded-xl bg-bg-card border border-white/10 text-center space-y-6">
        <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-500/20 px-3 py-1 rounded-md">
          <span>HTTP 404</span>
        </div>

        <div className="space-y-2">
          <h1 className="type-page-title text-zinc-100">Page not found</h1>
          <p className="type-small text-zinc-400 leading-relaxed">
            The requested route does not exist on this server.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-bg-panel border border-white/10 text-left font-mono text-xs space-y-2">
          <div className="type-label text-zinc-400">Quick links</div>
          <ul className="space-y-2 text-blue-400">
            <li>
              <Link href="/" className="hover:underline inline-flex items-center min-h-11">
                &rarr; / (Homepage)
              </Link>
            </li>
            <li>
              <Link href="/dashboard" className="hover:underline inline-flex items-center min-h-11">
                &rarr; /dashboard (Prompt Studio)
              </Link>
            </li>
            <li>
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline inline-flex items-center min-h-11"
              >
                &rarr; GitHub Repository
              </a>
            </li>
          </ul>
        </div>

        <div>
          <Link href="/" className="btn-primary btn-interactive w-full">
            Return to Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
