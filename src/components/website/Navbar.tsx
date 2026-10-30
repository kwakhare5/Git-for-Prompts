'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GithubIcon } from './ui-tokens';

export function Navbar() {
  const pathname = usePathname();

  if (
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/sign-in') ||
    pathname?.startsWith('/sign-up')
  ) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 bg-[#09090b]/90 backdrop-blur-md border-b border-white/10">
      <div className="section-shell">
        <div className="h-16 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 sm:gap-2.5 min-h-11 min-w-0 pr-1 sm:pr-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="Git for Prompts Logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md shrink-0"
            />
            <span className="type-small font-semibold text-zinc-100 truncate">
              Git for Prompts
            </span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub repository"
              className="btn-ghost min-w-11 justify-center tab-interactive whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              <GithubIcon className="w-4 h-4 text-zinc-400 shrink-0" />
              <span className="hidden sm:inline">GitHub</span>
            </a>

            <Link
              href="/dashboard"
              className="btn-site-primary btn-interactive whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              Open studio
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
