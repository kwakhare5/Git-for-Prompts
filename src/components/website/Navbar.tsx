'use client';

import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useAuth, UserButton } from '@clerk/nextjs';
import { Menu, X } from 'lucide-react';
import { GithubIcon } from './ui-tokens';

const NAV_LINKS = [
  { label: 'Features', href: '/#features' },
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'CLI', href: '/#cli' },
  { label: 'FAQ', href: '/#faq' },
] as const;

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

function subscribeScroll(onStoreChange: () => void) {
  window.addEventListener('scroll', onStoreChange, { passive: true });
  return () => window.removeEventListener('scroll', onStoreChange);
}

const getScrollSnapshot = () => window.scrollY > 12;
const getServerScrollSnapshot = () => false;

function NavbarShell({ showSignIn, showUserAvatar }: { showSignIn: boolean; showUserAvatar: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    getScrollSnapshot,
    getServerScrollSnapshot
  );

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 border-b transition-colors duration-200 ${
        scrolled || mobileOpen
          ? 'bg-bg-page/85 backdrop-blur-md border-white/10'
          : 'bg-transparent border-transparent'
      }`}
    >
      <div className="section-shell">
        <div className="h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-2.5 min-h-11 md:min-h-9 min-w-0 pr-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            >
              <Image
                src="/icon.svg"
                alt="Git for Prompts Logo"
                width={28}
                height={28}
                unoptimized
                className="w-7 h-7 rounded-md shrink-0"
              />
              <span className="type-small font-semibold text-zinc-100 truncate">
                Git for Prompts
              </span>
            </Link>

            <nav aria-label="Page sections" className="hidden md:flex items-center gap-1">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="btn-ghost tab-interactive whitespace-nowrap"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <nav aria-label="Primary actions" className="flex items-center gap-2 shrink-0">
            <a
              href="https://github.com/kwakhare5/Git-for-Prompts"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub repository"
              className="btn-ghost md:min-w-9 justify-center tab-interactive whitespace-nowrap hidden sm:inline-flex"
            >
              <GithubIcon className="w-4 h-4 text-zinc-300 shrink-0" />
              <span>GitHub</span>
            </a>

            {showSignIn && (
              <Link
                href="/sign-in"
                className="btn-secondary tab-interactive whitespace-nowrap hidden sm:inline-flex"
              >
                Sign in
              </Link>
            )}

            <Link href="/dashboard" className="btn-primary btn-interactive whitespace-nowrap">
              Open studio
            </Link>

            {showUserAvatar && (
              <div className="hidden sm:inline-flex items-center pl-1">
                <UserButton appearance={{ elements: { avatarBox: 'w-11 h-11 md:w-9 md:h-9' } }} />
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              className="md:hidden min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border border-white/10 bg-bg-card text-zinc-200 hover:border-white/20 tab-interactive"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" strokeWidth={1.5} />
              ) : (
                <Menu className="w-5 h-5" strokeWidth={1.5} />
              )}
            </button>
          </nav>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 py-3 space-y-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex items-center min-h-11 px-3 rounded-lg type-small text-zinc-300 hover:text-zinc-100 hover:bg-bg-panel"
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 mt-2 border-t border-white/10 flex items-center gap-2">
              {showSignIn && (
                <Link
                  href="/sign-in"
                  onClick={() => setMobileOpen(false)}
                  className="btn-secondary flex-1 justify-center"
                >
                  Sign in
                </Link>
              )}
              <a
                href="https://github.com/kwakhare5/Git-for-Prompts"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary flex-1 justify-center"
              >
                <GithubIcon className="w-4 h-4 text-zinc-300 shrink-0" />
                <span>GitHub</span>
              </a>
              {showUserAvatar && (
                <div className="shrink-0 pl-1">
                  <UserButton appearance={{ elements: { avatarBox: 'w-11 h-11' } }} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

function ClerkNavbar() {
  const { isLoaded, isSignedIn } = useAuth();
  const showSignIn = isLoaded && !isSignedIn;
  const showUserAvatar = isLoaded && Boolean(isSignedIn);

  return <NavbarShell showSignIn={showSignIn} showUserAvatar={showUserAvatar} />;
}

export function Navbar() {
  const pathname = usePathname();

  if (
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/sign-in') ||
    pathname?.startsWith('/sign-up')
  ) {
    return null;
  }

  if (HAS_CLERK) {
    return <ClerkNavbar />;
  }

  return <NavbarShell showSignIn={true} showUserAvatar={false} />;
}
