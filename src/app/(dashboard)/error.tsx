'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/layout/brand-logo';
import { AlertOctagon, RotateCcw, Home } from 'lucide-react';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[dashboard error boundary]', error);
  }, [error]);

  return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 font-sans">
      <div className="w-full max-w-md p-8 rounded-xl border border-white/10 bg-bg-card flex flex-col items-center text-center space-y-6">
        <BrandLogo />

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20 type-label font-semibold">
          <AlertOctagon className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>Runtime error</span>
        </div>

        <div className="space-y-2">
          <h1 className="type-page-title text-zinc-100">
            Something went wrong
          </h1>
          <p className="type-small text-zinc-400 max-w-xs mx-auto">
            An unexpected error interrupted this page.
          </p>
        </div>

        {error.digest && (
          <div className="w-full p-3 rounded-xl bg-bg-panel border border-white/10 type-label text-rose-300 truncate">
            Digest: {error.digest}
          </div>
        )}

        <div className="flex items-center gap-3 w-full pt-2 type-label">
          <button
            type="button"
            onClick={reset}
            className="flex-1 btn-primary btn-interactive"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
            Try Again
          </button>
          <Link
            href="/dashboard"
            className="min-h-11 min-w-11 flex items-center justify-center border border-white/10 bg-bg-panel hover:border-white/20 text-zinc-300 hover:text-white rounded-lg tab-interactive"
            title="Return to Workspace"
            aria-label="Return to Workspace"
          >
            <Home className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>
    </div>
  );
}
