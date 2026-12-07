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
    <header className="sticky top-0 z-50 bg-bg-page border-b border-zinc-800/80">
      <div className="section-shell">
        <div className="h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="Git for Prompts Logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-md shrink-0"
            />
            <span className="type-small font-semibold text-zinc-100">
              Git for Prompts
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              <GithubIcon className="w-4 h-4 text-zinc-500" />
              <span>GitHub</span>
            </a>

            <Link
              href="/dashboard"
              className="btn-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              Open dashboard
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
