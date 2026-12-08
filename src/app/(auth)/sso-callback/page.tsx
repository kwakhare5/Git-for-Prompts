'use client';

import Link from 'next/link';
import { AuthenticateWithRedirectCallback } from '@clerk/nextjs';
import { Loader2 } from 'lucide-react';
import { AuthCardShell } from '@/components/auth/auth-card-shell';

const HAS_CLERK = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function SsoCallbackPage() {
  return (
    <AuthCardShell
      heading="Completing sign-in"
      subtitle="Finalizing your session and opening your studio."
    >
      <div className="flex flex-col items-center justify-center py-4 gap-3 text-zinc-300 type-small">
        <Loader2 className="w-5 h-5 animate-spin text-blue-300" strokeWidth={1.5} />
        <span>Redirecting...</span>
      </div>

      {HAS_CLERK ? (
        <AuthenticateWithRedirectCallback
          signInFallbackRedirectUrl="/dashboard"
          signUpFallbackRedirectUrl="/dashboard"
        />
      ) : (
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      )}
    </AuthCardShell>
  );
}
