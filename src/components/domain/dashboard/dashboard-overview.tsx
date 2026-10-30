import React from 'react';
import Link from 'next/link';
import { getKappaBand } from '@gfp/core';
import { PromptRepositoriesList, type PromptWithStats } from './prompt-repositories-list';

export interface DashboardStats {
  nonErrorPassRate: string;
  nonErrorPassed: number;
  nonErrorTotal: number;
  latestJudgeKappa: number | null;
  heldOutRunCount: number;
  totalAttempts: number;
  totalTokens: number | null;
}

interface DashboardOverviewProps {
  prompts: PromptWithStats[];
  stats: DashboardStats;
  createHref?: string;
  emptyState?: React.ReactNode;
  /** The landing replica renders the title as plain text so the page keeps one H1. */
  titleTag?: 'h1' | 'p';
}

function getKappaSubtitle(kappa: number | null): { text: string; tone: string } {
  if (kappa === null) {
    return { text: 'No calibration run yet', tone: 'text-zinc-300' };
  }
  const band = getKappaBand(kappa);
  switch (band) {
    case 'very_good':
      return { text: 'Very good agreement (> 0.80)', tone: 'text-emerald-300' };
    case 'good':
      return { text: 'Good agreement (0.60–0.80)', tone: 'text-emerald-300' };
    case 'fair':
      return { text: 'Fair agreement (0.40–0.60)', tone: 'text-amber-300' };
    case 'weak':
      return { text: 'Weak agreement (< 0.40)', tone: 'text-rose-300' };
  }
}

function getHeldOutDisplay(count: number): { value: string; subtitle: string; tone: string } {
  if (count === 0) {
    return {
      value: 'Locked clean',
      subtitle: 'Held-out split untouched',
      tone: 'text-emerald-300',
    };
  }
  if (count === 1) {
    return {
      value: '1 run',
      subtitle: '1 verification run logged',
      tone: 'text-zinc-100',
    };
  }
  return {
    value: `${count} runs (caution)`,
    subtitle: 'Multiple held-out runs risk overfitting',
    tone: 'text-amber-300',
  };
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
  const kappaMeta = getKappaSubtitle(stats.latestJudgeKappa);
  const heldOutMeta = getHeldOutDisplay(stats.heldOutRunCount);

  const cards = [
    {
      label: 'Non-error pass rate',
      value: stats.nonErrorPassRate,
      tone: stats.nonErrorPassRate === '—' ? 'text-zinc-100' : 'text-emerald-300',
      subtitle:
        stats.nonErrorTotal > 0
          ? `${stats.nonErrorPassed}/${stats.nonErrorTotal} non-error attempts`
          : 'No target version attempts',
    },
    {
      label: 'Latest judge Kappa',
      value: stats.latestJudgeKappa !== null ? stats.latestJudgeKappa.toFixed(2) : 'Unchecked',
      tone: kappaMeta.tone,
      subtitle: kappaMeta.text,
    },
    {
      label: 'Held-out status',
      value: heldOutMeta.value,
      tone: heldOutMeta.tone,
      subtitle: heldOutMeta.subtitle,
    },
    {
      label: 'Attempts & tokens',
      value: stats.totalAttempts.toLocaleString(),
      tone: 'text-zinc-100',
      subtitle:
        stats.totalTokens !== null
          ? `${stats.totalTokens.toLocaleString()} tokens`
          : 'unknown tokens',
    },
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col items-start gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <TitleTag className="type-page-title text-zinc-100">Prompts</TitleTag>
          <p className="type-small text-zinc-400 mt-1">
            Version, diff, and evaluate prompt repositories with error-isolated judge metrics.
          </p>
        </div>
        <Link href={createHref} className="btn-primary w-full shrink-0 sm:w-auto">
          Create prompt
        </Link>
      </div>

      {/* 4-Card Eval Health Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-white/10 bg-bg-card p-5 space-y-1.5"
          >
            <div className="type-label text-zinc-400">{card.label}</div>
            <div className={`type-number text-2xl ${card.tone}`}>{card.value}</div>
            <div className="type-label text-zinc-400">{card.subtitle}</div>
          </div>
        ))}
      </div>

      {prompts.length === 0 ? (
        emptyState ?? (
          <div className="rounded-xl border border-white/10 bg-bg-card p-8 text-center">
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
