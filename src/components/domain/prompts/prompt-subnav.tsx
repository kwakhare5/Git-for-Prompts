'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Eye, Edit3, Split } from 'lucide-react';

interface PromptSubnavProps {
  promptId: string;
  testCount?: number;
}

export function PromptSubnav({ promptId }: PromptSubnavProps) {
  const pathname = usePathname();
  const baseUrl = `/dashboard/prompts/${promptId}`;

  const tabs = [
    { label: '1. Overview', href: baseUrl, icon: Eye, exact: true },
    { label: '2. Editor', href: `${baseUrl}/edit`, icon: Edit3 },
    { label: '3. Diff', href: `${baseUrl}/diff`, icon: Split },
  ];

  return (
    <nav className="flex items-center gap-2 border-b border-zinc-800/90 pb-3 type-label overflow-x-auto">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-1.5 px-3.5 min-h-11 rounded-lg font-semibold tab-interactive shrink-0 ${
              isActive
                ? 'bg-zinc-100/10 text-zinc-100 border border-zinc-800'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-panel'
            }`}
          >
            <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
