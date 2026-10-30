'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { FeedbackModal } from './feedback-modal';
import { Tooltip } from '@/components/website/ui-tokens';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  FolderGit2,
  GitBranch,
  GitCompare,
  Key,
  LayoutDashboard,
  PlusCircle,
  ShieldCheck,
  Terminal,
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

export function DashboardSidebar({
  prompts = [],
  isDemo = false,
  className,
  onNavigate,
  activePath,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const [isCollapsed, setIsCollapsed] = useState(false);

  const navItems = [
    { label: 'Prompts', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Create prompt', href: '/dashboard/new', icon: PlusCircle },
    { label: 'API keys', href: '/dashboard/api-keys', icon: Key },
  ];

  return (
    <aside
      className={`bg-bg-card border-r border-white/10 flex flex-col justify-between transition-all duration-200 select-none z-40 ${
        isCollapsed ? 'w-16' : 'w-64'
      } ${className ?? ''}`}
    >
      {/* Top Header & Navigation */}
      <div className="space-y-5 p-4">
        {/* Logo & Collapse Button */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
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
                <span className="font-semibold text-sm text-zinc-100 block truncate group-hover:text-white">
                  Git for Prompts
                </span>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            aria-label={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
            className="min-h-11 min-w-11 rounded-lg bg-bg-panel hover:border-white/20 border border-white/10 text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-sky-400" strokeWidth={1.5} />
            ) : (
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>

        {/* Main Navigation Items */}
        <nav className="space-y-1 type-label" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPath === item.href;

            const linkContent = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 px-3 py-2 min-h-11 rounded-lg tab-interactive font-semibold border ${
                  isActive
                    ? 'bg-blue-600 text-white border-blue-500/80'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border-transparent'
                } ${isCollapsed ? 'justify-center' : ''}`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-zinc-400'}`}
                  strokeWidth={1.5}
                />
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
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2 type-label text-zinc-400 px-1">
              <span className="flex items-center gap-1.5">
                <FolderGit2 className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
                Repositories ({prompts.length})
              </span>
              <Link
                href="/dashboard/new"
                onClick={onNavigate}
                className="inline-flex items-center min-h-11 px-1.5 text-zinc-300 hover:text-white hover:underline tab-interactive"
              >
                + New
              </Link>
            </div>

            <div className="space-y-1 max-h-52 overflow-y-auto pr-1 type-label">
              {prompts.map((p) => {
                const href = `/dashboard/prompts/${p.id}`;
                const isCurrentRepo = currentPath === href || currentPath.startsWith(`${href}/`);
                return (
                  <Link
                    key={p.id}
                    href={href}
                    onClick={onNavigate}
                    className={`px-2.5 py-2 min-h-11 rounded-lg flex items-center justify-between gap-2 tab-interactive border ${
                      isCurrentRepo
                        ? 'bg-blue-600 text-white border-blue-500/80'
                        : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border-transparent hover:border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isCurrentRepo ? 'bg-white' : 'bg-zinc-600'
                        }`}
                      />
                      <span className="truncate type-label font-medium">{p.name}</span>
                    </div>
                    <span
                      className={`type-number text-xs px-1.5 py-0.5 rounded-md border tabular-nums shrink-0 ${
                        isCurrentRepo
                          ? 'bg-white/15 text-white border-white/25'
                          : 'bg-bg-panel text-zinc-300 border-white/10'
                      }`}
                    >
                      v{p.versionCount || 1}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Footer & User Profile */}
      <div className="p-4 border-t border-white/10 space-y-3">
        {/* CLI Quickstart Box */}
        {!isCollapsed && (
          <div className="p-3 rounded-xl bg-bg-panel border border-white/10 text-zinc-400 space-y-1 type-label">
            <div className="flex items-center justify-between gap-2 text-zinc-200 type-label">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-zinc-300" strokeWidth={1.5} />
                <span>CLI Tool</span>
              </span>
            </div>
            <code className="text-zinc-200 block truncate font-mono text-xs">
              $ npx gitforprompts init
            </code>
          </div>
        )}

        {/* In-App Feedback Widget */}
        <FeedbackModal isCollapsed={isCollapsed} />

        {/* Signed-in account */}
        <div className="border-t border-white/10 pt-3">
          {isDemo ? (
            <div className="flex min-h-11 items-center gap-3 min-w-0" aria-hidden="true">
              <div className="w-10 h-10 rounded-full bg-zinc-700 shrink-0 flex items-center justify-center type-label font-semibold text-zinc-300">
                KW
              </div>
              {!isCollapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Karan Wakhare</div>
                  <div className="type-small text-zinc-400 truncate">kwakhare5@gmail.com</div>
                </div>
              )}
            </div>
          ) : process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
            <SidebarUserButton isCollapsed={isCollapsed} />
          ) : (
            <div className="flex min-h-11 items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-bg-panel text-zinc-100 border border-white/10 font-semibold text-xs flex items-center justify-center shrink-0">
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

interface MobileSidebarContextValue {
  isMobileSidebarOpen: boolean;
  openMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  isCommandOpen: boolean;
  openCommandPalette: () => void;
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
 * Client shell that owns the mobile navigation drawer and ⌘K command jump palette
 * for the studio layout.
 */
export function DashboardShell({
  prompts = [],
  children,
}: {
  prompts?: PromptSummary[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  // The route the drawer was opened on: any navigation closes it automatically.
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null);
  const isMobileSidebarOpen = drawerRoute !== null && drawerRoute === pathname;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const [isCommandOpen, setIsCommandOpen] = useState(false);

  const openMobileSidebar = useCallback(() => setDrawerRoute(pathname), [pathname]);

  // User-initiated close: hand focus back to the hamburger.
  const closeMobileSidebar = useCallback(() => {
    setDrawerRoute(null);
    triggerRef.current?.focus();
  }, []);

  const openCommandPalette = useCallback(() => setIsCommandOpen(true), []);

  const handleJump = useCallback(
    (href: string) => {
      setIsCommandOpen(false);
      router.push(href);
    },
    [router]
  );

  // Global Cmd+K / Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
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
    () => ({
      isMobileSidebarOpen,
      openMobileSidebar,
      closeMobileSidebar,
      triggerRef,
      isCommandOpen,
      openCommandPalette,
    }),
    [isMobileSidebarOpen, openMobileSidebar, closeMobileSidebar, isCommandOpen, openCommandPalette]
  );

  return (
    <MobileSidebarContext.Provider value={contextValue}>
      {children}

      {/* Global Command Jump Palette (⌘K / Ctrl+K) */}
      <CommandDialog
        open={isCommandOpen}
        onOpenChange={setIsCommandOpen}
        title="Jump to prompt or studio view"
        description="Search workspace routes, prompt repositories, and evaluation tabs."
        className="bg-bg-card border border-white/10 ring-0 sm:max-w-lg"
      >
        <Command className="bg-bg-card text-zinc-100">
          <CommandInput
            placeholder="Jump to prompts, repositories, or eval tabs..."
            className="text-zinc-100 placeholder:text-zinc-500"
          />
          <CommandList className="max-h-80 p-1">
            <CommandEmpty className="py-6 text-center type-small text-zinc-400">
              No matching routes or repositories.
            </CommandEmpty>

            <CommandGroup heading="Workspace">
              <CommandItem
                value="Prompts dashboard"
                onSelect={() => handleJump('/dashboard')}
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
              >
                <LayoutDashboard className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>Prompts</span>
                <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                  /dashboard
                </span>
              </CommandItem>
              <CommandItem
                value="Create prompt new repository"
                onSelect={() => handleJump('/dashboard/new')}
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
              >
                <PlusCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>Create prompt</span>
                <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                  /dashboard/new
                </span>
              </CommandItem>
              <CommandItem
                value="API keys credentials"
                onSelect={() => handleJump('/dashboard/api-keys')}
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
              >
                <Key className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>API keys</span>
                <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                  /dashboard/api-keys
                </span>
              </CommandItem>
            </CommandGroup>

            {prompts.length > 0 && (
              <>
                <CommandSeparator className="bg-white/10 my-1" />
                <CommandGroup heading="Prompt repositories & eval tabs">
                  {prompts.map((p) => {
                    const base = `/dashboard/prompts/${p.id}`;
                    return (
                      <React.Fragment key={p.id}>
                        <CommandItem
                          value={`${p.name} overview ${p.id}`}
                          onSelect={() => handleJump(base)}
                          className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
                        >
                          <FolderGit2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span className="truncate font-medium">{p.name}</span>
                          <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                            Overview
                          </span>
                        </CommandItem>
                        <CommandItem
                          value={`${p.name} tests eval suite ${p.id}`}
                          onSelect={() => handleJump(`${base}/tests`)}
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
                        >
                          <FlaskConical className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{p.name} · Tests</span>
                          <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                            4. Tests
                          </span>
                        </CommandItem>
                        <CommandItem
                          value={`${p.name} compare bootstrap ${p.id}`}
                          onSelect={() => handleJump(`${base}/compare`)}
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
                        >
                          <GitCompare className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{p.name} · Compare</span>
                          <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                            5. Compare
                          </span>
                        </CommandItem>
                        <CommandItem
                          value={`${p.name} judge check kappa ${p.id}`}
                          onSelect={() => handleJump(`${base}/judge-check`)}
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{p.name} · Judge Check</span>
                          <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                            6. Judge Check
                          </span>
                        </CommandItem>
                        <CommandItem
                          value={`${p.name} bisect regression ${p.id}`}
                          onSelect={() => handleJump(`${base}/bisect`)}
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-blue-600 data-selected:text-white"
                        >
                          <GitBranch className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{p.name} · Bisect</span>
                          <span className="ml-auto font-mono text-xs text-zinc-400 group-data-selected/command-item:text-white/80">
                            7. Bisect
                          </span>
                        </CommandItem>
                      </React.Fragment>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </CommandDialog>

      {isMobileSidebarOpen && (
        <div className="md:hidden">
          <div
            className="fixed inset-0 z-40 bg-black/75 transition-opacity"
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
