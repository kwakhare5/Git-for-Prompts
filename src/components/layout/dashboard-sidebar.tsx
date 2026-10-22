'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { FeedbackModal } from './feedback-modal';
import { BadgeVersion, Tooltip } from '@/components/website/ui-tokens';
import {
  LayoutDashboard,
  PlusCircle,
  Key,
  Webhook,
  ChevronLeft,
  ChevronRight,
  Terminal,
  FolderGit2,
  X,
} from 'lucide-react';

// Clerk's UserButton stays in its own chunk so marketing pages never download it.
const SidebarUserButton = dynamic(
  () => import('./sidebar-user-button').then((mod) => mod.SidebarUserButton),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-11 items-center gap-3" aria-hidden="true">
        <div className="w-10 h-10 rounded-full bg-zinc-800 shrink-0" />
        <div className="space-y-1.5">
          <div className="h-3 w-24 rounded bg-zinc-800" />
          <div className="h-3 w-32 rounded bg-zinc-800/70" />
        </div>
      </div>
    ),
  }
);

interface PromptSummary {
  id: string;
  name: string;
  versionCount?: number;
}

interface DashboardSidebarProps {
  prompts?: PromptSummary[];
  isDemo?: boolean;
  /** Extra classes appended to the root element. Default rendering is unchanged when omitted. */
  className?: string;
  /** Optional hook fired when a navigation link is followed (used to close the mobile drawer). */
  onNavigate?: () => void;
  /** Route used for active-link highlighting; defaults to the current pathname. */
  activePath?: string;
}

export function DashboardSidebar({ prompts = [], isDemo = false, className, onNavigate, activePath }: DashboardSidebarProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    { label: 'Prompts', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Create prompt', href: '/dashboard/new', icon: PlusCircle },
    { label: 'API keys', href: '/dashboard/api-keys', icon: Key },
    { label: 'Webhooks', href: '/dashboard/webhooks', icon: Webhook },
  ];

  return (
    <aside
      className={`bg-bg-card border-r border-zinc-800/90 flex flex-col justify-between transition-all duration-300 select-none z-40 ${
        isCollapsed ? 'w-16' : 'w-64'
      } ${className ?? ''}`}
    >
      {/* Top Header & Navigation */}
      <div className="space-y-6 p-4">
        {/* Logo & Collapse Button */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-800/80">
          <Link
            href="/"
            onClick={onNavigate}
            className="flex items-center gap-2.5 min-w-0 min-h-11 group"
            title="Return to Home Page"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon.svg"
              alt="Git for Prompts Logo"
              width={28}
              height={28}
              className="w-7 h-7 rounded-lg shrink-0"
            />
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-bold text-sm tracking-tight text-zinc-100 block truncate group-hover:text-white">
                  Git for Prompts
                </span>
              </div>
            )}
          </Link>

          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
            className="min-h-11 min-w-11 rounded-lg bg-bg-panel hover:bg-zinc-700 border border-zinc-800 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4 text-blue-300" strokeWidth={1.5} /> : <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />}
          </button>
        </div>

        {/* Main Navigation Items */}
        <nav className="space-y-1 type-label">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPath === item.href;

            const linkContent = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 px-3 py-2.5 min-h-11 rounded-xl tab-interactive font-semibold ${
                  isActive
                    ? 'bg-blue-500/10 text-blue-200 border border-blue-500/25'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border border-transparent'
                } ${isCollapsed ? 'justify-center' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-300' : 'text-zinc-400'}`} strokeWidth={1.5} />
                {!isCollapsed && <span>{item.label}</span>}
              </Link>
            );

            return isCollapsed ? (
              <Tooltip key={item.href} text={item.label} position="right">
                {linkContent}
              </Tooltip>
            ) : (
              linkContent
            );
          })}
        </nav>

        {/* Prompt Repositories Subtree */}
        {!isCollapsed && prompts.length > 0 && (
          <div className="pt-4 border-t border-zinc-800/80 space-y-2">
            <div className="flex items-center justify-between gap-2 type-label text-zinc-500 px-1">
              <span className="flex items-center gap-1.5">
                <FolderGit2 className="w-3 h-3 text-zinc-400" strokeWidth={1.5} />
                Repositories ({prompts.length})
              </span>
              <Link
                href="/dashboard/new"
                onClick={onNavigate}
                className="inline-flex items-center min-h-11 px-1 text-zinc-300 hover:underline lowercase tab-interactive"
              >
                +new
              </Link>
            </div>

            <div className="space-y-1 max-h-48 overflow-y-auto pr-1 type-label">
              {prompts.length === 0 ? (
                <div className="p-3 bg-bg-page rounded-xl border border-zinc-800/90 text-zinc-500 text-center space-y-1.5 type-small">
                  <div>No repositories yet</div>
                  <Link
                    href="/dashboard/new"
                    onClick={onNavigate}
                    className="inline-flex items-center justify-center min-h-11 px-2 type-label text-zinc-300 hover:underline tab-interactive"
                  >
                    + Create Repository
                  </Link>
                </div>
              ) : (
                prompts.map((p) => {
                  const href = `/dashboard/prompts/${p.id}`;
                  const isCurrentRepo = currentPath === href || currentPath.startsWith(`${href}/`);
                  return (
                    <Link
                      key={p.id}
                      href={href}
                      onClick={onNavigate}
                      className={`px-2 py-2 min-h-11 rounded-xl flex items-center justify-between gap-2 tab-interactive border ${
                        isCurrentRepo
                          ? 'bg-blue-500/10 text-blue-200 border-blue-500/25'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border-transparent hover:border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${isCurrentRepo ? 'bg-blue-300' : 'bg-zinc-600'}`} />
                        <span className="truncate type-label font-medium">{p.name}</span>
                      </div>
                      <BadgeVersion>
                        {`v${p.versionCount || 1}`}
                      </BadgeVersion>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Footer & User Profile */}
      <div className="p-4 border-t border-zinc-800/90 space-y-3">
        {/* CLI Quickstart Box */}
        {!isCollapsed && (
          <div className="p-3 rounded-xl bg-bg-page border border-zinc-800 text-zinc-400 space-y-1 type-label">
            <div className="flex items-center justify-between gap-2 text-zinc-200 type-label">
              <span className="flex items-center gap-1">
                <Terminal className="w-3 h-3 text-zinc-300" strokeWidth={1.5} /> CLI Tool
              </span>
            </div>
            <code className="text-zinc-200 block truncate font-mono text-xs">$ npx gitforprompts init</code>
          </div>
        )}

        {/* In-App Feedback Widget */}
        <FeedbackModal isCollapsed={isCollapsed} />

        {/* Signed-in account */}
        <div className="border-t border-zinc-800/80 pt-3">
          {isDemo ? (
            <div className="flex min-h-11 items-center gap-3 min-w-0" aria-hidden="true">
              <div className="w-10 h-10 rounded-full bg-zinc-700 shrink-0 flex items-center justify-center type-label font-semibold text-zinc-300">
                KW
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Karan Wakhare</div>
                  <div className="type-small text-zinc-500 truncate">kwakhare5@gmail.com</div>
                </div>
              )}
            </div>
          ) : process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
            <SidebarUserButton isCollapsed={isCollapsed} />
          ) : (
            <div className="flex min-h-11 items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-zinc-100/10 text-zinc-100 border border-zinc-800 font-semibold text-xs flex items-center justify-center shrink-0">
                DEV
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Developer</div>
                  <div className="type-small text-zinc-500 truncate">Local workspace</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

interface MobileSidebarContextValue {
  isMobileSidebarOpen: boolean;
  openMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

const MobileSidebarContext = createContext<MobileSidebarContextValue | null>(null);

export function useMobileSidebar(): MobileSidebarContextValue {
  const context = useContext(MobileSidebarContext);
  if (!context) {
    throw new Error('useMobileSidebar must be used inside <DashboardShell>');
  }
  return context;
}

/**
 * Client shell that owns the mobile navigation drawer state for the studio layout.
 * Renders its children untouched and layers the <md drawer on top.
 */
export function DashboardShell({
  prompts = [],
  children,
}: {
  prompts?: PromptSummary[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // The route the drawer was opened on: any navigation closes it automatically.
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null);
  const isMobileSidebarOpen = drawerRoute !== null && drawerRoute === pathname;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const openMobileSidebar = useCallback(() => setDrawerRoute(pathname), [pathname]);

  // User-initiated close: hand focus back to the hamburger.
  const closeMobileSidebar = useCallback(() => {
    setDrawerRoute(null);
    triggerRef.current?.focus();
  }, []);

  // While open: move focus into the drawer, trap Escape, and lock page scroll.
  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    drawerRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMobileSidebar();
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileSidebarOpen, closeMobileSidebar]);

  // Grow past the md breakpoint -> desktop sidebar takes over.
  useEffect(() => {
    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerRoute(null);
    };
    desktopQuery.addEventListener('change', handleChange);
    return () => desktopQuery.removeEventListener('change', handleChange);
  }, []);

  const contextValue = useMemo<MobileSidebarContextValue>(
    () => ({ isMobileSidebarOpen, openMobileSidebar, closeMobileSidebar, triggerRef }),
    [isMobileSidebarOpen, openMobileSidebar, closeMobileSidebar]
  );

  return (
    <MobileSidebarContext.Provider value={contextValue}>
      {children}

      {isMobileSidebarOpen && (
        <div className="md:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/70 transition-opacity"
            onClick={closeMobileSidebar}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            tabIndex={-1}
            className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-bg-card border-r border-zinc-800/90 flex flex-col overflow-hidden outline-none"
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-zinc-800/80">
              <span className="type-label text-zinc-400 pl-2">Navigation</span>
              <button
                type="button"
                onClick={closeMobileSidebar}
                aria-label="Close navigation"
                className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex">
              <DashboardSidebar
                prompts={prompts}
                isDemo={false}
                className="h-full overflow-y-auto"
                onNavigate={closeMobileSidebar}
              />
            </div>
          </div>
        </div>
      )}
    </MobileSidebarContext.Provider>
  );
}
