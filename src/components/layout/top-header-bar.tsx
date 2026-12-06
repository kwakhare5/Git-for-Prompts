'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, GitBranch, Menu, ShieldCheck } from 'lucide-react';
import { useMobileSidebar } from './dashboard-sidebar';

export function TopHeaderBar() {
  const pathname = usePathname();
  const { isMobileSidebarOpen, openMobileSidebar, triggerRef } = useMobileSidebar();

  // Split pathname into breadcrumb segments
  const segments = pathname ? pathname.split('/').filter(Boolean) : [];

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    ...segments.map((seg, idx) => {
      const href = '/' + segments.slice(0, idx + 1).join('/');
      // Format human-readable segment title
      let label = seg;
      if (seg === 'dashboard') label = 'Dashboard';
      else if (seg === 'prompts') label = 'Prompts';
      else if (seg === 'api-keys') label = 'API Keys';
      else if (seg === 'webhooks') label = 'Webhooks';
      else if (seg === 'new') label = 'New Repository';
      else if (seg === 'edit') label = 'Edit Bundle';
      else if (seg === 'diff') label = 'Diff Viewer';
      else if (seg === 'compare') label = 'A/B Compare';
      else if (seg === 'tests') label = 'Eval Suite';
      else if (seg.length > 12) label = `${seg.slice(0, 8)}…`;

      return { label, href };
    }),
  ];

  return (
    <header className="h-12 border-b border-zinc-800/90 bg-bg-card px-4 md:px-6 flex items-center justify-between gap-3 text-xs text-zinc-400 select-none z-30 sticky top-0">
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {/* Mobile Navigation Trigger (<md only) */}
        <button
          ref={triggerRef}
          type="button"
          onClick={openMobileSidebar}
          aria-label="Open navigation"
          aria-expanded={isMobileSidebarOpen}
          aria-controls="mobile-navigation-drawer"
          className="md:hidden min-h-11 min-w-11 -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:text-zinc-100 hover:bg-bg-panel border border-transparent hover:border-zinc-800 transition-colors cursor-pointer shrink-0"
          title="Open navigation"
        >
          <Menu className="w-5 h-5" strokeWidth={1.5} />
        </button>

        {/* Breadcrumb Path Trail */}
        <nav className="flex items-center gap-1.5 min-w-0 overflow-x-auto type-label" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <div key={crumb.href + idx} className="flex items-center gap-1.5 shrink-0">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" strokeWidth={1.5} />}
                <Link
                  href={crumb.href}
                  className={`tab-interactive font-semibold truncate max-w-[140px] ${
                    isLast
                      ? 'text-zinc-100 font-bold pointer-events-none'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {crumb.label}
                </Link>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Environment & VCS Branch Pills */}
      <div className="hidden sm:flex items-center gap-3 shrink-0 type-label">
        <span className="flex items-center gap-1 h-8 bg-bg-page border border-zinc-800 px-2.5 rounded-lg text-zinc-300">
          <GitBranch className="w-3 h-3 text-zinc-100" strokeWidth={1.5} />
          <span className="font-bold text-zinc-200">main</span>
        </span>

        <span className="flex items-center gap-1 h-8 bg-emerald-500/10 border border-emerald-500/20 px-2.5 rounded-lg text-emerald-300 font-bold">
          <ShieldCheck className="w-3 h-3" strokeWidth={1.5} />
          <span>Local-First VCS</span>
        </span>
      </div>
    </header>
  );
}
