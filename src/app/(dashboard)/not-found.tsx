import Link from 'next/link';
import { BrandLogo } from '@/components/layout/brand-logo';
import { Compass, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="flex items-center justify-center min-h-[70vh] p-6 font-sans select-none">
      <div className="w-full max-w-md p-8 rounded-xl border border-white/10 bg-bg-card flex flex-col items-center text-center space-y-6">
        <BrandLogo />

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-bg-panel text-zinc-300 border border-white/10 type-label font-semibold">
          <Compass className="w-3.5 h-3.5" strokeWidth={1.5} />
          <span>404 Not Found</span>
        </div>

        <div className="space-y-2">
          <h1 className="type-page-title text-zinc-100">
            Prompt or route not found
          </h1>
          <p className="type-small text-zinc-400 leading-relaxed max-w-xs mx-auto">
            The requested prompt repository or page does not exist.
          </p>
        </div>

        <Link
          href="/dashboard"
          className="btn-primary w-full btn-interactive"
        >
          <Home className="w-4 h-4" strokeWidth={1.5} />
          Return to Workspace
        </Link>
      </div>
    </div>
  );
}
