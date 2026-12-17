'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, FolderGit2, LayoutDashboard, PlusCircle, Terminal, X } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';
import { BrandLogo } from './brand-logo';

const SidebarUserButton = dynamic(
  () => import('./sidebar-user-button').then((mod) => mod.SidebarUserButton),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-11 items-center gap-3" aria-hidden="true">
        <div className="w-11 h-11 rounded-full bg-zinc-800 shrink-0" />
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
  clerkConfigured?: boolean;
  className?: string;
  onNavigate?: () => void;
  activePath?: string;
  hideCollapseButton?: boolean;
}

interface MobileSidebarContextValue {
  isMobileSidebarOpen: boolean;
  openMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  isSidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
  clerkConfigured: boolean;
}

const MobileSidebarContext = createContext<MobileSidebarContextValue | null>(null);

export function useMobileSidebar(): MobileSidebarContextValue {
  const context = useContext(MobileSidebarContext);
  if (!context) throw new Error('useMobileSidebar must be used inside <DashboardShell>');
  return context;
}

const NAV_ITEMS = [
  { label: 'Prompts', href: '/dashboard', icon: LayoutDashboard, iconClass: 'text-blue-300' },
  { label: 'Create prompt', href: '/dashboard/new', icon: PlusCircle, iconClass: 'text-emerald-300' },
] as const;

export function DashboardSidebar({
  prompts = [],
  clerkConfigured,
  className,
  onNavigate,
  activePath,
  hideCollapseButton = false,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const shellContext = useContext(MobileSidebarContext);
  const [localCollapsed, setLocalCollapsed] = useState(false);

  const isCollapsed = hideCollapseButton ? false : (shellContext?.isSidebarCollapsed ?? localCollapsed);
  const toggleCollapsed = hideCollapseButton
    ? undefined
    : (shellContext?.toggleSidebarCollapsed ?? (() => setLocalCollapsed((prev) => !prev)));
  const showClerkUser = clerkConfigured ?? shellContext?.clerkConfigured ?? false;

  return (
    <aside
      className={`bg-bg-card border-r border-white/10 flex flex-col justify-between transition-all duration-200 select-none z-40 ${
        isCollapsed ? 'w-16' : 'w-56'
      } ${className ?? ''}`}
    >
      <div className={`space-y-4 ${isCollapsed ? 'p-2.5' : 'p-3.5'}`}>
        <div
          className={`flex pb-3 border-b border-white/10 ${
            isCollapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2'
          }`}
        >
          <BrandLogo
            href="/"
            onClick={onNavigate}
            title="Return to Home Page"
            subtitle={null}
            iconSize={24}
            hideText={isCollapsed}
            className={`min-w-0 min-h-11 md:min-h-9 ${isCollapsed ? 'justify-center w-9' : ''}`}
          />
          {!hideCollapseButton && toggleCollapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
              aria-expanded={!isCollapsed}
              title={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
              className="min-h-11 min-w-11 md:min-h-8 md:min-w-8 rounded-lg bg-bg-panel hover:border-white/20 border border-white/10 text-zinc-300 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4 text-blue-300" strokeWidth={1.5} />
              ) : (
                <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>

        <nav className="space-y-1 type-label" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = currentPath === item.href;
            const linkContent = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-2.5 px-3 py-1.5 min-h-11 md:min-h-9 rounded-lg tab-interactive font-semibold border ${
                  isActive
                    ? 'bg-primary text-primary-foreground border-blue-400/35'
                    : 'text-zinc-300 hover:text-zinc-100 hover:bg-bg-panel border-transparent'
                } ${isCollapsed ? 'justify-center px-0' : ''}`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.iconClass}`} strokeWidth={1.5} />
                {!isCollapsed && <span>{item.label}</span>}
              </Link>
            );
            return isCollapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                <TooltipContent side="right" sideOffset={8} className="bg-bg-panel text-zinc-100 border border-white/10">
                  {item.label}
                </TooltipContent>
              </Tooltip>
            ) : linkContent;
          })}
        </nav>

        {!isCollapsed && prompts.length > 0 && (
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between px-2 type-label text-zinc-400">
              <span>Saved prompts</span>
              <span className="type-number text-xs text-zinc-400">{prompts.length}</span>
            </div>
            <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
              {prompts.map((p) => {
                const isSelected = currentPath?.includes(p.id);
                return (
                  <Link
                    key={p.id}
                    href={`/dashboard/prompts/${p.id}`}
                    onClick={onNavigate}
                    className={`flex items-center justify-between px-2.5 min-h-11 md:min-h-8 rounded-lg type-small tab-interactive ${
                      isSelected
                        ? 'bg-bg-panel text-zinc-100 border border-white/10 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel/60 border border-transparent'
                    }`}
                  >
                    <span className="truncate flex items-center gap-2 min-w-0">
                      <FolderGit2 className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-blue-300' : 'text-zinc-500'}`} strokeWidth={1.5} />
                      <span className="truncate">{p.name}</span>
                    </span>
                    {typeof p.versionCount === 'number' && (
                      <span className="type-number text-xs text-zinc-400 shrink-0 ml-2">v{p.versionCount}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className={`${isCollapsed ? 'p-2.5' : 'p-3.5'} border-t border-white/10 space-y-2`}>
        {!isCollapsed && (
          <a href={CLI_QUICKSTART_URL} className="flex items-center gap-2 p-2.5 min-h-11 rounded-xl bg-bg-panel border border-white/10 type-label text-zinc-200 hover:border-white/20 hover:text-white">
            <Terminal className="w-3.5 h-3.5 text-orange-400" strokeWidth={1.5} />
            CLI setup
          </a>
        )}
        <div className={`rounded-xl bg-bg-panel border border-white/10 ${isCollapsed ? 'p-1.5 flex justify-center' : 'p-2'}`}>
          {showClerkUser ? (
            <SidebarUserButton isCollapsed={isCollapsed} />
          ) : (
            <div className="flex min-h-11 md:min-h-9 items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-bg-card text-zinc-100 border border-white/10 font-semibold text-xs flex items-center justify-center shrink-0">
                DEV
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Developer</div>
                  <div className="type-small text-zinc-400 truncate">Local workspace</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export function DashboardShell({
  prompts = [],
  clerkConfigured = false,
  children,
}: {
  prompts?: PromptSummary[];
  clerkConfigured?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null);
  const isMobileSidebarOpen = drawerRoute !== null && drawerRoute === pathname;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const openMobileSidebar = useCallback(() => setDrawerRoute(pathname), [pathname]);
  const closeMobileSidebar = useCallback(() => {
    setDrawerRoute(null);
    triggerRef.current?.focus();
  }, []);
  const toggleSidebarCollapsed = useCallback(() => setIsSidebarCollapsed((prev) => !prev), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    drawerRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobileSidebar();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobileSidebarOpen, closeMobileSidebar]);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) setDrawerRoute(null); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const contextValue = useMemo<MobileSidebarContextValue>(
    () => ({
      isMobileSidebarOpen,
      openMobileSidebar,
      closeMobileSidebar,
      triggerRef,
      isSidebarCollapsed,
      toggleSidebarCollapsed,
      clerkConfigured,
    }),
    [isMobileSidebarOpen, openMobileSidebar, closeMobileSidebar, isSidebarCollapsed, toggleSidebarCollapsed, clerkConfigured]
  );

  return (
    <MobileSidebarContext.Provider value={contextValue}>
      {children}
      {isMobileSidebarOpen && (
        <div className="md:hidden">
          <div className="fixed inset-0 z-40 bg-black/75 transition-opacity" onClick={closeMobileSidebar} aria-hidden="true" />
          <div
            ref={drawerRef}
            id="mobile-navigation-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace navigation"
            tabIndex={-1}
            className="fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] bg-bg-card border-r border-white/10 flex flex-col overflow-hidden outline-none"
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-white/10">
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
                clerkConfigured={clerkConfigured}
                className="h-full overflow-y-auto"
                onNavigate={closeMobileSidebar}
                hideCollapseButton
              />
            </div>
          </div>
        </div>
      )}
    </MobileSidebarContext.Provider>
  );
}
