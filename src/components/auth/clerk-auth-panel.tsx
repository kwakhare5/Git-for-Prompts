'use client';

import { useEffect, useState } from 'react';
import { ClerkLoaded, ClerkLoading, SignIn, SignUp } from '@clerk/nextjs';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { clerkAppearance } from '@/lib/clerk-appearance';

interface ClerkAuthPanelProps {
  mode: 'sign-in' | 'sign-up';
}

export function ClerkAuthPanel({ mode }: ClerkAuthPanelProps) {
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setStalled(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="w-full">
      <ClerkLoading>
        <div
          aria-busy="true"
          aria-label="Loading authentication form"
          className="w-full rounded-xl border border-white/10 bg-bg-card p-6 space-y-5"
        >
          <div className="space-y-2 text-center">
            <div className="h-5 w-44 mx-auto rounded bg-bg-panel animate-pulse" />
            <div className="h-4 w-56 mx-auto rounded bg-bg-panel/80 animate-pulse" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="h-11 rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
            <div className="h-11 rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="h-3.5 w-24 rounded bg-bg-panel animate-pulse" />
              <div className="h-11 w-full rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
            </div>
            <div className="space-y-1.5">
              <div className="h-3.5 w-20 rounded bg-bg-panel animate-pulse" />
              <div className="h-11 w-full rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
            </div>
          </div>

          <div className="h-11 w-full rounded-lg bg-blue-600/30 border border-blue-500/30 animate-pulse" />

          {stalled && (
            <div
              role="status"
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-left space-y-2"
            >
              <div className="flex items-start gap-2 type-small text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" strokeWidth={1.5} />
                <span>
                  Clerk is taking longer than expected to load. Check if a browser extension or network firewall is blocking Clerk, or reload the page.
                </span>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn-secondary min-h-11 px-3 type-label inline-flex items-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Reload page</span>
              </button>
            </div>
          )}
        </div>
      </ClerkLoading>

      <ClerkLoaded>
        {mode === 'sign-in' ? (
          <SignIn
            appearance={clerkAppearance}
            path="/sign-in"
            routing="path"
            signUpUrl="/sign-up"
            fallbackRedirectUrl="/dashboard"
          />
        ) : (
          <SignUp
            appearance={clerkAppearance}
            path="/sign-up"
            routing="path"
            signInUrl="/sign-in"
            fallbackRedirectUrl="/dashboard"
          />
        )}
      </ClerkLoaded>
    </div>
  );
}
