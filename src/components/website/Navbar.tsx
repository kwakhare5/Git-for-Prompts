'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth, UserButton } from '@clerk/nextjs';
import { BrandLogo } from '@/components/layout/brand-logo';

function subscribeScroll(onStoreChange: () => void) {
  window.addEventListener('scroll', onStoreChange, { passive: true });
  return () => window.removeEventListener('scroll', onStoreChange);
}

const getScrollSnapshot = () => window.scrollY > 12;
const getServerScrollSnapshot = () => false;

function NavbarShell({ showSignIn, showUserAvatar }: { showSignIn: boolean; showUserAvatar: boolean }) {
  const scrolled = useSyncExternalStore(
    subscribeScroll,
    getScrollSnapshot,
    getServerScrollSnapshot
  );

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 border-b transition-colors duration-200 ${
        scrolled
          ? 'bg-bg-page/85 backdrop-blur-md border-white/10'
          : 'bg-transparent border-transparent'
      }`}
    >
      <div className="section-shell">
        <div className="h-14 flex items-center justify-between gap-4">
          <BrandLogo
            href="/dashboard"
            subtitle={null}
            className="min-h-11 md:min-h-9 min-w-0 pr-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
            textClassName="type-small font-semibold text-zinc-100 truncate"
          />

          <nav aria-label="Primary actions" className="flex items-center gap-2 shrink-0">
            {showSignIn && (
              <Link
                href="/sign-in"
                className="btn-secondary tab-interactive whitespace-nowrap"
              >
                Sign in
              </Link>
            )}

            <Link href="/dashboard" className="btn-primary btn-interactive whitespace-nowrap">
              Open studio
            </Link>

            {showUserAvatar && (
              <div className="inline-flex items-center pl-1">
                <UserButton appearance={{ elements: { avatarBox: 'w-11 h-11 md:w-9 md:h-9' } }} />
              </div>
            )}
          </nav>
        </div>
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

export function Navbar({ clerkConfigured = false }: { clerkConfigured?: boolean }) {
  const pathname = usePathname();

  if (
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/sign-in') ||
    pathname?.startsWith('/sign-up')
  ) {
    return null;
  }

  if (clerkConfigured) {
    return <ClerkNavbar />;
  }

  return <NavbarShell showSignIn={true} showUserAvatar={false} />;
}
