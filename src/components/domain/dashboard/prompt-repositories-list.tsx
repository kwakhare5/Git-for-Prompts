'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { CompareVerdict } from '@gfp/core';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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

type ViewMode = 'table' | 'grid';
type SortKey = 'name' | 'versionCount' | 'tests' | 'updatedAt';
type SortDirection = 'asc' | 'desc';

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

function comparePrompts(a: PromptWithStats, b: PromptWithStats, key: SortKey): number {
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

function VersionBadge({ versionCount }: { versionCount: number }) {
  return (
    <span className="bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md type-number text-xs">
      v{versionCount}
    </span>
  );
}

function TestSuiteCell({ prompt }: { prompt: PromptWithStats }) {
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

function SortHeader({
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

export function PromptRepositoriesList({ prompts }: { prompts: PromptWithStats[] }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'updatedAt',
    direction: 'desc',
  });

  const filteredPrompts = useMemo(() => {
    const query = searchQuery.toLowerCase();
    const filtered = prompts.filter(
      (p) =>
        p.name.toLowerCase().includes(query) ||
        (p.description && p.description.toLowerCase().includes(query))
    );

    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => comparePrompts(a, b, sort.key) * direction);
  }, [prompts, searchQuery, sort]);

  const toggleSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'updatedAt' ? 'desc' : 'asc' }
    );
  };

  return (
    <div className="space-y-4 font-sans">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 panel border-white/10">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search prompts by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg pl-3.5 pr-16 py-1.5 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-400/50 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-11 md:min-h-8 min-w-11 md:min-w-8 px-2.5 type-label text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 type-label">
          <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Table view"
              className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
                viewMode === 'table' ? 'bg-bg-card text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
                viewMode === 'grid' ? 'bg-bg-card text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {filteredPrompts.length === 0 ? (
        <div className="text-center border border-white/10 rounded-xl bg-bg-card text-zinc-400 type-small space-y-3 py-12">
          <p className="text-zinc-400">
            {searchQuery ? `No prompts match "${searchQuery}"` : 'No prompts yet.'}
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="min-h-11 px-3 text-blue-300 hover:text-blue-200 font-semibold underline cursor-pointer"
          >
            Reset search
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="panel border-white/10 overflow-hidden">
          <Table className="type-small">
            <TableHeader className="bg-bg-panel border-b border-white/10">
              <TableRow className="border-white/10 hover:bg-transparent">
                <SortHeader
                  label="Prompt name"
                  sortKey="name"
                  activeKey={sort.key}
                  direction={sort.direction}
                  onSort={toggleSort}
                  className="pl-4 h-auto py-1"
                />
                <TableHead className="px-3.5 py-2.5 type-label font-medium text-zinc-400 hidden md:table-cell h-auto">
                  Description
                </TableHead>
                <SortHeader
                  label="Version"
                  sortKey="versionCount"
                  activeKey={sort.key}
                  direction={sort.direction}
                  onSort={toggleSort}
                  className="h-auto py-1"
                />
                <SortHeader
                  label="Tests"
                  sortKey="tests"
                  activeKey={sort.key}
                  direction={sort.direction}
                  onSort={toggleSort}
                  className="h-auto py-1"
                />
                <TableHead className="px-3.5 py-2.5 pr-4 text-right type-label font-medium text-zinc-400 h-auto">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-white/10 font-sans">
              {filteredPrompts.map((prompt) => (
                <TableRow
                  key={prompt.id}
                  className="border-white/10 hover:bg-bg-panel/60 transition-colors"
                >
                  <TableCell className="px-3.5 py-2.5 pl-4 font-semibold text-zinc-100 whitespace-nowrap">
                    <Link
                      href={`/dashboard/prompts/${prompt.id}`}
                      className="hover:text-blue-300 tab-interactive inline-flex items-center min-h-11 md:min-h-8"
                    >
                      {prompt.name}
                    </Link>
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 text-zinc-400 max-w-xs truncate type-small hidden md:table-cell">
                    {prompt.description || '—'}
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 whitespace-nowrap">
                    <VersionBadge versionCount={prompt.versionCount} />
                  </TableCell>
                  <TableCell className="px-3.5 py-2.5 whitespace-nowrap">
                    <TestSuiteCell prompt={prompt} />
                  </TableCell>
                  <TableCell className="px-3.5 py-2 pr-4 text-right type-label whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/tests`}
                        className="btn-secondary md:!min-h-8 md:!px-3 tab-interactive"
                      >
                        Tests
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}`}
                        className="btn-primary md:!min-h-8 md:!px-3 btn-interactive"
                      >
                        Open studio
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-sans">
          {filteredPrompts.map((prompt) => {
            const passed = prompt.testsPassed;
            const failed = prompt.testsFailed ?? Math.max(0, prompt.testsTotal - passed);
            const errors = prompt.testsError ?? 0;
            const validTotal = passed + failed;

            return (
              <div
                key={prompt.id}
                className="panel border-white/10 p-4 md:p-5 flex flex-col justify-between space-y-4 transition-colors hover:border-white/20"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/dashboard/prompts/${prompt.id}`}
                      className="type-h3 text-zinc-100 hover:text-blue-300 tab-interactive truncate"
                    >
                      {prompt.name}
                    </Link>
                    <span className="shrink-0">
                      <VersionBadge versionCount={prompt.versionCount} />
                    </span>
                  </div>
                  <p className="type-small text-zinc-400 line-clamp-2 leading-relaxed">
                    {prompt.description || 'No description provided.'}
                  </p>
                </div>

                <div className="space-y-3 pt-3 border-t border-white/10">
                  {prompt.latestVerdict && (
                    <div className="flex items-center justify-end">
                      <VerdictBadge verdict={prompt.latestVerdict} />
                    </div>
                  )}

                  {prompt.testsTotal > 0 ? (
                    <div className="flex items-center gap-2.5">
                      <AttemptStackBar
                        passed={passed}
                        failed={failed}
                        errors={errors}
                        height={8}
                        className="flex-1"
                      />
                      <span className="type-number text-xs text-zinc-200 shrink-0">
                        {validTotal > 0 ? `${passed}/${validTotal}` : `0/${prompt.testsTotal}`}
                      </span>
                      {errors > 0 && (
                        <span className="type-number text-xs text-amber-300 shrink-0">
                          {errors} err
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="type-label text-zinc-500">No evaluation attempts recorded yet.</p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Link
                      href={`/dashboard/prompts/${prompt.id}/tests`}
                      className="btn-secondary tab-interactive"
                    >
                      Tests
                    </Link>
                    <Link
                      href={`/dashboard/prompts/${prompt.id}`}
                      className="btn-primary btn-interactive"
                    >
                      Open studio
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
