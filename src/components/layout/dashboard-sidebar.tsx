'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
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
  isCommandOpen: boolean;
  openCommandPalette: () => void;
  isSidebarCollapsed: boolean;
  toggleSidebarCollapsed: () => void;
}

const MobileSidebarContext = createContext<MobileSidebarContextValue | null>(null);

export function useMobileSidebar(): MobileSidebarContextValue {
  const context = useContext(MobileSidebarContext);
  if (!context) {
    throw new Error('useMobileSidebar must be used inside <DashboardShell>');
  }
  return context;
}

export function DashboardSidebar({
  prompts = [],
  className,
  onNavigate,
  activePath,
  hideCollapseButton = false,
}: DashboardSidebarProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  const shellContext = useContext(MobileSidebarContext);
  const [localCollapsed, setLocalCollapsed] = useState(false);

  const isCollapsed = hideCollapseButton
    ? false
    : shellContext
    ? shellContext.isSidebarCollapsed
    : localCollapsed;

  const toggleCollapsed = hideCollapseButton
    ? undefined
    : shellContext
    ? shellContext.toggleSidebarCollapsed
    : () => setLocalCollapsed((prev) => !prev);

  const navItems = [
    { label: 'Prompts', href: '/dashboard', icon: LayoutDashboard, iconClass: 'text-blue-300' },
    { label: 'Create prompt', href: '/dashboard/new', icon: PlusCircle, iconClass: 'text-emerald-300' },
    { label: 'API keys', href: '/dashboard/api-keys', icon: Key, iconClass: 'text-yellow-300' },
  ];

  return (
    <aside
      className={`bg-bg-card border-r border-white/10 flex flex-col justify-between transition-all duration-200 select-none z-40 ${
        isCollapsed ? 'w-16' : 'w-56'
      } ${className ?? ''}`}
    >
      <div className={`space-y-4 ${isCollapsed ? 'p-2.5' : 'p-3.5'}`}>
        <div
          className={`flex pb-3 border-b border-white/10 ${
            isCollapsed
              ? 'flex-col items-center gap-2'
              : 'items-center justify-between gap-2'
          }`}
        >
          <Link
            href="/"
            onClick={onNavigate}
            className={`flex items-center gap-2 min-w-0 min-h-11 md:min-h-9 group ${
              isCollapsed ? 'justify-center w-9' : ''
            }`}
            title="Return to Home Page"
          >
            <Image
              src="/icon.svg"
              alt="Git for Prompts Logo"
              width={24}
              height={24}
              unoptimized
              className="w-6 h-6 rounded-md shrink-0"
            />
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-semibold text-sm text-zinc-100 block truncate group-hover:text-white">
                  Git for Prompts
                </span>
              </div>
            )}
          </Link>

          {!hideCollapseButton && toggleCollapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
              aria-expanded={!isCollapsed}
              className="min-h-11 min-w-11 md:min-h-8 md:min-w-8 rounded-lg bg-bg-panel hover:border-white/20 border border-white/10 text-zinc-300 hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title={isCollapsed ? 'Expand Sidebar (⌘B)' : 'Collapse Sidebar (⌘B)'}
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
          {navItems.map((item) => {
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
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : item.iconClass}`}
                  strokeWidth={1.5}
                />
                {!isCollapsed && <span>{item.label}</span>}
              </Link>
            );

            return isCollapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={8}
                  className="bg-bg-panel text-zinc-100 border border-white/10"
                >
                  {item.label}
                </TooltipContent>
              </Tooltip>
            ) : (
              linkContent
            );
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
                      <FolderGit2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-blue-300' : 'text-zinc-500'
                        }`}
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{p.name}</span>
                    </span>
                    {typeof p.versionCount === 'number' && (
                      <span className="type-number text-xs text-zinc-400 shrink-0 ml-2">
                        v{p.versionCount}
                      </span>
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
          <div className="p-2.5 rounded-xl bg-bg-panel border border-white/10 text-zinc-400 space-y-1 type-label">
            <div className="flex items-center justify-between gap-2 text-zinc-200 type-label">
              <span className="flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-orange-400" strokeWidth={1.5} />
                <span>CLI tool</span>
              </span>
            </div>
            <code className="text-zinc-200 block truncate font-mono text-xs">
              $ npx gitforprompts init
            </code>
          </div>
        )}

        <div
          className={`rounded-xl bg-bg-panel border border-white/10 ${
            isCollapsed ? 'p-1.5 flex justify-center' : 'p-2'
          }`}
        >
          {process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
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
  children,
}: {
  prompts?: PromptSummary[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null);
  const isMobileSidebarOpen = drawerRoute !== null && drawerRoute === pathname;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const openMobileSidebar = useCallback(() => setDrawerRoute(pathname), [pathname]);

  const closeMobileSidebar = useCallback(() => {
    setDrawerRoute(null);
    triggerRef.current?.focus();
  }, []);

  const openCommandPalette = useCallback(() => setIsCommandOpen(true), []);
  const toggleSidebarCollapsed = useCallback(() => setIsSidebarCollapsed((prev) => !prev), []);

  const handleJump = useCallback(
    (href: string) => {
      setIsCommandOpen(false);
      router.push(href);
    },
    [router]
  );

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        setIsCommandOpen((prev) => !prev);
      } else if (key === 'b') {
        event.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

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
      isSidebarCollapsed,
      toggleSidebarCollapsed,
    }),
    [
      isMobileSidebarOpen,
      openMobileSidebar,
      closeMobileSidebar,
      isCommandOpen,
      openCommandPalette,
      isSidebarCollapsed,
      toggleSidebarCollapsed,
    ]
  );

  return (
    <MobileSidebarContext.Provider value={contextValue}>
      {children}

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
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                          className="min-h-11 px-3 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
                          className="min-h-11 px-3 pl-7 rounded-lg cursor-pointer data-selected:bg-primary data-selected:text-primary-foreground"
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
