'use client';

import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { CompareVerdict } from '@gfp/core';
import { TableHead } from '@/components/ui/table';
import { AttemptStackBar } from '@/components/domain/evals/eval-charts';
import { VerdictBadge } from '@/components/domain/evals/eval-ui';

export interface PromptWithStats {
  id: string;
  name: string;
  description: string | null;
  versionCount: number;
  testsPassed: number;
  testsFailed?: number;
  testsError?: number;
  testsTotal: number;
  latestVerdict?: CompareVerdict | null;
  updatedAt?: Date | string;
}

export type SortKey = 'name' | 'versionCount' | 'tests' | 'updatedAt';
export type SortDirection = 'asc' | 'desc';

function passRatio(prompt: PromptWithStats): number {
  const failed = prompt.testsFailed ?? 0;
  const validTotal = prompt.testsPassed + failed;
  if (validTotal === 0) return -1;
  return prompt.testsPassed / validTotal;
}

function updatedTime(prompt: PromptWithStats): number {
  if (!prompt.updatedAt) return 0;
  const value =
    prompt.updatedAt instanceof Date ? prompt.updatedAt.getTime() : Date.parse(prompt.updatedAt);
  return Number.isNaN(value) ? 0 : value;
}

export function comparePrompts(a: PromptWithStats, b: PromptWithStats, key: SortKey): number {
  switch (key) {
    case 'name':
      return a.name.localeCompare(b.name);
    case 'versionCount':
      return a.versionCount - b.versionCount;
    case 'tests':
      return passRatio(a) - passRatio(b);
    case 'updatedAt':
      return updatedTime(a) - updatedTime(b);
  }
}

export function VersionBadge({ versionCount }: { versionCount: number }) {
  return (
    <span className="bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md type-number text-xs">
      v{versionCount}
    </span>
  );
}

export function TestSuiteCell({ prompt }: { prompt: PromptWithStats }) {
  const passed = prompt.testsPassed;
  const failed = prompt.testsFailed ?? Math.max(0, prompt.testsTotal - passed);
  const errors = prompt.testsError ?? 0;
  const validTotal = passed + failed;

  if (prompt.testsTotal === 0) {
    return (
      <div className="flex items-center gap-2.5">
        <Link
          href={`/dashboard/prompts/${prompt.id}/tests`}
          className="inline-flex items-center min-h-11 md:min-h-8 px-2 text-zinc-300 hover:text-white underline underline-offset-4 type-label"
        >
          Add test cases
        </Link>
        {prompt.latestVerdict && <VerdictBadge verdict={prompt.latestVerdict} />}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <AttemptStackBar
        passed={passed}
        failed={failed}
        errors={errors}
        height={8}
        className="w-20 shrink-0"
      />
      <span className="type-number text-xs text-zinc-200">
        {validTotal > 0 ? `${passed}/${validTotal}` : `0/${prompt.testsTotal}`}
      </span>
      {errors > 0 && (
        <span className="type-number text-xs px-1.5 py-0.5 rounded-md border bg-orange-500/10 border-orange-500/20 text-orange-300">
          {errors} err
        </span>
      )}
      {prompt.latestVerdict && <VerdictBadge verdict={prompt.latestVerdict} />}
    </div>
  );
}

export function SortHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const isActive = activeKey === sortKey;
  const Icon = isActive ? (direction === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <TableHead
      aria-sort={isActive ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={className}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1.5 min-h-11 md:min-h-8 px-1 whitespace-nowrap tab-interactive type-label ${
          isActive ? 'text-zinc-100 font-semibold' : 'text-zinc-400 font-medium hover:text-zinc-200'
        }`}
      >
        {label}
        <Icon
          className={`w-3.5 h-3.5 ${isActive ? 'text-blue-300' : 'text-zinc-500'}`}
          strokeWidth={1.5}
        />
      </button>
    </TableHead>
  );
}
