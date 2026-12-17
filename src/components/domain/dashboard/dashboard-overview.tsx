import React from 'react';
import Link from 'next/link';
import { Activity, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { PromptRepositoriesList, type PromptWithStats } from './prompt-repositories-list';
import { getKappaDisplayMeta } from '@/components/domain/evals/eval-ui';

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
  titleTag?: 'h1' | 'p';
}

function getKappaSubtitle(kappa: number | null): { text: string; tone: string } {
  if (kappa === null) {
    return { text: 'Needs ~40 labelled outputs', tone: 'text-zinc-400' };
  }
  const meta = getKappaDisplayMeta(kappa);
  return { text: meta.rangeLabel, tone: meta.textClass };
}

function getHeldOutDisplay(count: number): { value: string; subtitle: string; tone: string } {
  if (count === 0) {
    return {
      value: 'Clean',
      subtitle: '0 final test runs used',
      tone: 'text-emerald-300',
    };
  }
  if (count === 1) {
    return {
      value: '1 run',
      subtitle: '1 final check logged',
      tone: 'text-zinc-100',
    };
  }
  return {
    value: `${count} runs (caution)`,
    subtitle: 'Running final tests again can overfit',
    tone: 'text-yellow-300',
  };
}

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
      label: 'Pass rate (valid runs)',
      value: stats.nonErrorPassRate,
      tone: stats.nonErrorPassRate === '—' ? 'text-zinc-100' : 'text-emerald-300',
      icon: CheckCircle2,
      iconTone: 'text-emerald-400',
      subtitle:
        stats.nonErrorTotal > 0
          ? `${stats.nonErrorPassed} / ${stats.nonErrorTotal} valid runs`
          : 'No runs on latest version',
    },
    {
      label: 'Judge agreement',
      value: stats.latestJudgeKappa !== null ? stats.latestJudgeKappa.toFixed(2) : 'Not checked',
      tone: kappaMeta.tone,
      icon: ShieldCheck,
      iconTone: 'text-orange-400',
      subtitle: kappaMeta.text,
    },
    {
      label: 'Final test set',
      value: heldOutMeta.value,
      tone: heldOutMeta.tone,
      icon: Lock,
      iconTone: 'text-yellow-300',
      subtitle: heldOutMeta.subtitle,
    },
    {
      label: 'Total runs and tokens',
      value: stats.totalAttempts.toLocaleString(),
      tone: 'text-zinc-100',
      icon: Activity,
      iconTone: 'text-purple-300',
      subtitle:
        stats.totalTokens !== null
          ? `${stats.totalTokens.toLocaleString()} tokens`
          : 'unknown tokens',
    },
  ];

  return (
    <div className="space-y-5 font-sans">
      <div className="flex flex-col items-start gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <TitleTag className="type-page-title text-zinc-100">Prompts</TitleTag>
          <p className="type-small text-zinc-400 mt-1">
            Versioned prompts, repeat runs, and regression checks.
          </p>
        </div>
        <Link href={createHref} className="btn-primary btn-interactive w-full shrink-0 sm:w-auto">
          Create prompt
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-white/10 bg-bg-card p-4 md:p-5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="type-label text-zinc-400">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.iconTone}`} strokeWidth={1.5} />
              </div>
              <div className={`type-number text-xl md:text-2xl ${card.tone}`}>{card.value}</div>
              <div className="type-label text-zinc-400">{card.subtitle}</div>
            </div>
          );
        })}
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
