'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Menu, Search } from 'lucide-react';
import { useMobileSidebar } from './dashboard-sidebar';

export function TopHeaderBar({ pathnameOverride }: { pathnameOverride?: string }) {
  const currentPath = usePathname();
  const pathname = pathnameOverride ?? currentPath;
  const { isMobileSidebarOpen, openMobileSidebar, triggerRef, openCommandPalette } =
    useMobileSidebar();

  // Split pathname into breadcrumb segments
  const segments = pathname ? pathname.split('/').filter(Boolean) : [];

  const breadcrumbs = segments.map((seg, idx) => {
    let href = '/' + segments.slice(0, idx + 1).join('/');
    let label = seg;
    if (seg === 'dashboard') label = 'Dashboard';
    else if (seg === 'prompts') {
      label = 'Prompts';
      href = '/dashboard';
    } else if (seg === 'api-keys') label = 'API keys';
    else if (seg === 'new') label = 'New prompt';
    else if (seg === 'edit') label = 'Edit';
    else if (seg === 'diff') label = 'Diff';
    else if (seg === 'tests') label = 'Tests';
    else if (seg === 'compare') label = 'Compare';
    else if (seg === 'judge-check') label = 'Judge Check';
    else if (seg === 'bisect') label = 'Bisect';
    else if (seg.length > 12) label = `${seg.slice(0, 8)}…`;

    return { label, href };
  });

  return (
    <header className="min-h-14 md:min-h-12 border-b border-white/10 bg-bg-card px-4 md:px-5 flex items-center justify-between gap-3 text-xs text-zinc-400 select-none z-30 sticky top-0">
      <div className="flex items-center gap-1.5 min-w-0 flex-1">
        {/* Mobile Navigation Trigger (<md only) */}
        <button
          ref={triggerRef}
          type="button"
          onClick={openMobileSidebar}
          aria-label="Open navigation"
          aria-expanded={isMobileSidebarOpen}
          aria-controls="mobile-navigation-drawer"
          className="md:hidden min-h-11 min-w-11 -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:text-zinc-100 hover:bg-bg-panel border border-transparent hover:border-white/10 transition-colors cursor-pointer shrink-0"
          title="Open navigation"
        >
          <Menu className="w-5 h-5" strokeWidth={1.5} />
        </button>

        {/* Breadcrumb Path Trail */}
        <nav
          className="flex items-center gap-1.5 min-w-0 overflow-x-auto type-label"
          aria-label="Breadcrumb"
        >
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <div key={crumb.href + idx} className="flex items-center gap-1.5 shrink-0">
                {idx > 0 && (
                  <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" strokeWidth={1.5} />
                )}
                <Link
                  href={crumb.href}
                  className={`inline-flex items-center min-h-11 md:min-h-8 px-1 tab-interactive font-semibold truncate max-w-[140px] ${
                    isLast ? 'text-zinc-100 pointer-events-none' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {crumb.label}
                </Link>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Subtle ⌘K Command Jump Button */}
      <button
        type="button"
        onClick={openCommandPalette}
        aria-label="Jump to prompt or view (Command K)"
        className="min-h-11 md:min-h-8 px-2.5 rounded-lg bg-bg-panel border border-white/10 hover:border-white/20 text-zinc-300 hover:text-zinc-100 inline-flex items-center gap-2 type-label transition-colors cursor-pointer shrink-0"
      >
        <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" strokeWidth={1.5} />
        <span className="hidden sm:inline text-zinc-400">Jump to...</span>
        <kbd className="font-mono text-xs px-1.5 py-0.5 rounded bg-bg-card border border-white/10 text-zinc-300">
          ⌘K
        </kbd>
      </button>
    </header>
  );
}
