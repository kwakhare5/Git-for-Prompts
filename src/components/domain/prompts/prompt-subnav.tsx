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
    { label: '1. Overview', href: baseUrl, icon: Eye, exact: true },
    { label: '2. Editor', href: `${baseUrl}/edit`, icon: Edit3 },
    { label: '3. Diff', href: `${baseUrl}/diff`, icon: Split },
    {
      label: '4. Tests',
      href: `${baseUrl}/tests`,
      icon: FlaskConical,
      badge: testCount && testCount > 0 ? testCount : undefined,
    },
    { label: '5. Compare', href: `${baseUrl}/compare`, icon: GitCompare },
    { label: '6. Judge Check', href: `${baseUrl}/judge-check`, icon: ShieldCheck },
    { label: '7. Bisect', href: `${baseUrl}/bisect`, icon: GitBranch },
  ];

  return (
    <nav
      aria-label="Prompt studio sections"
      className="flex items-center gap-1.5 border-b border-white/10 pb-3 type-label overflow-x-auto"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex items-center gap-2 px-3.5 min-h-11 rounded-lg font-semibold tab-interactive shrink-0 border ${
              isActive
                ? 'bg-blue-600 text-white border-blue-500/80'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel border-transparent hover:border-white/10'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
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
