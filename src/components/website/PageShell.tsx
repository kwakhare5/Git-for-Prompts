import React from 'react';
import { DeveloperFooter } from './DeveloperFooter';

type PageShellProps = {
  children: React.ReactNode;
};

/**
 * Shared outer frame for the /about, /privacy, /contact and /developers pages:
 * page background, centred 72rem column, 64/80px section rhythm, developer footer.
 */
export function PageShell({ children }: PageShellProps) {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-bg-page text-zinc-100 font-sans">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-20 font-sans w-full flex-1">
        <div className="space-y-16 sm:space-y-20">{children}</div>
      </main>
      <DeveloperFooter />
    </div>
  );
}
