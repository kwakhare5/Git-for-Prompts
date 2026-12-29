import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/layout/brand-logo';
import { getAuthUserId, isClerkConfigured } from '@/lib/auth';

interface AuthCardShellProps {
  heading: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthCardShell({ heading, subtitle, children, footer }: AuthCardShellProps) {
  return (
    <div className="w-full max-w-md mx-auto p-5 sm:p-6 rounded-xl border border-white/10 bg-bg-card space-y-5">
      <div className="flex flex-col items-center text-center space-y-4">
        <BrandLogo
          href="/"
          subtitle={null}
          iconSize={32}
          className="min-h-11"
          textClassName="text-lg font-semibold text-zinc-100"
        />
        <div className="space-y-2">
          <h1 className="type-h1 text-zinc-100">{heading}</h1>
          <p className="type-small text-zinc-400 max-w-xs mx-auto">{subtitle}</p>
        </div>
      </div>

      <div className="space-y-4">{children}</div>

      {footer && <div className="pt-1">{footer}</div>}
    </div>
  );
}

export async function renderAuthFallbackCard(): Promise<ReactNode | null> {
  if (!isClerkConfigured()) {
    return (
      <AuthCardShell heading="Local dev mode" subtitle="Local dev mode — Clerk keys not configured">
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      </AuthCardShell>
    );
  }

  const userId = await getAuthUserId();
  if (userId) {
    return (
      <AuthCardShell
        heading="Already signed in"
        subtitle="You are signed in. Open your prompts and test workspace."
      >
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      </AuthCardShell>
    );
  }

  return null;
}
