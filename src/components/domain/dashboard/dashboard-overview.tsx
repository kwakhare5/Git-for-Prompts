import React from 'react';
import Link from 'next/link';
import { PromptRepositoriesList, type PromptWithStats } from './prompt-repositories-list';

export interface DashboardStats {
  totalPrompts: number;
  totalVersions: number;
  avgPassRate: string;
  totalKeys: number;
}

interface DashboardOverviewProps {
  prompts: PromptWithStats[];
  stats: DashboardStats;
  createHref?: string;
  emptyState?: React.ReactNode;
  /** The landing replica renders the title as plain text so the page keeps one H1. */
  titleTag?: 'h1' | 'p';
}

/**
 * The real dashboard overview, shared by the studio page and the landing
 * replica so both always render the same components and layout.
 */
export function DashboardOverview({
  prompts,
  stats,
  createHref = '/dashboard/new',
  emptyState,
  titleTag: TitleTag = 'h1',
}: DashboardOverviewProps) {
  const metrics = [
    { label: 'Total prompts', value: String(stats.totalPrompts), tone: 'text-zinc-100' },
    { label: 'Total versions', value: String(stats.totalVersions), tone: 'text-zinc-100' },
    { label: 'Avg pass rate', value: stats.avgPassRate, tone: stats.avgPassRate === '—' ? 'text-zinc-100' : 'text-emerald-300' },
    { label: 'API credentials', value: String(stats.totalKeys), tone: 'text-zinc-100' },
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col items-start gap-4 border-b border-zinc-800/90 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <TitleTag className="type-page-title text-zinc-100">Prompts</TitleTag>
          <p className="type-small text-zinc-400 mt-1">
            Manage, version, diff, and evaluate your prompt templates.
          </p>
        </div>
        <Link href={createHref} className="btn-primary w-full shrink-0 sm:w-auto">
          Create prompt
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-xl border border-zinc-800/90 bg-zinc-800/90 overflow-hidden">
        {metrics.map((metric) => (
          <div key={metric.label} className="bg-bg-card p-4">
            <div className="type-label text-zinc-500">{metric.label}</div>
            <div className={`type-number text-2xl mt-1 ${metric.tone}`}>{metric.value}</div>
          </div>
        ))}
      </div>

      {prompts.length === 0 ? (
        emptyState ?? (
          <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-8 text-center">
            <h2 className="type-h3 text-zinc-100">No prompts yet</h2>
            <p className="type-small text-zinc-400 mt-1">
              Create a prompt here or initialize one with the CLI.
            </p>
          </div>
        )
      ) : (
        <PromptRepositoriesList prompts={prompts} />
      )}
    </div>
  );
}
