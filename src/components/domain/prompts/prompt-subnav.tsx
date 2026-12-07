'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Edit3,
  Eye,
  FlaskConical,
  GitBranch,
  GitCompare,
  ShieldCheck,
  Split,
} from 'lucide-react';

interface PromptSubnavProps {
  promptId: string;
  testCount?: number;
}

export function PromptSubnav({ promptId, testCount }: PromptSubnavProps) {
  const pathname = usePathname();
  const baseUrl = `/dashboard/prompts/${promptId}`;

  const tabs = [
    { label: '1. Overview', href: baseUrl, icon: Eye, exact: true, iconClass: 'text-zinc-300' },
    { label: '2. Editor', href: `${baseUrl}/edit`, icon: Edit3, iconClass: 'text-blue-300' },
    { label: '3. Diff', href: `${baseUrl}/diff`, icon: Split, iconClass: 'text-purple-300' },
    {
      label: '4. Tests',
      href: `${baseUrl}/tests`,
      icon: FlaskConical,
      badge: testCount && testCount > 0 ? testCount : undefined,
      iconClass: 'text-emerald-300',
    },
    { label: '5. Compare', href: `${baseUrl}/compare`, icon: GitCompare, iconClass: 'text-pink-300' },
    { label: '6. Judge Check', href: `${baseUrl}/judge-check`, icon: ShieldCheck, iconClass: 'text-orange-300' },
    { label: '7. Bisect', href: `${baseUrl}/bisect`, icon: GitBranch, iconClass: 'text-yellow-300' },
  ];

  return (
    <nav
      aria-label="Prompt studio sections"
      className="flex items-center gap-1.5 border-b border-white/10 pb-2.5 type-label overflow-x-auto"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-2 px-3 min-h-11 md:min-h-8 rounded-lg font-semibold tab-interactive shrink-0 border ${
              isActive
                ? 'bg-primary text-primary-foreground border-blue-400/35'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border-transparent hover:border-white/10'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : tab.iconClass}`}
              strokeWidth={1.5}
            />
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`type-number text-xs px-1.5 py-0.5 rounded-md border tabular-nums ${
                  isActive
                    ? 'bg-white/15 text-white border-white/25'
                    : 'bg-bg-panel text-zinc-300 border-white/10'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
