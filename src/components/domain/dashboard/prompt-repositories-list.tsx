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
  isPublic: boolean;
  updatedAt?: Date | string;
}

type VisibilityFilter = 'all' | 'public' | 'private';
type ViewMode = 'table' | 'grid';
type SortKey = 'name' | 'versionCount' | 'tests' | 'isPublic' | 'updatedAt';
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
    case 'isPublic':
      return Number(a.isPublic) - Number(b.isPublic);
    case 'updatedAt':
      return updatedTime(a) - updatedTime(b);
  }
}

function VersionBadge({ versionCount }: { versionCount: number }) {
  return (
    <span className="bg-bg-panel text-zinc-100 border border-white/10 px-2 py-0.5 rounded-md type-number text-xs">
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
          className="inline-flex items-center min-h-11 px-2 text-zinc-300 hover:text-white underline underline-offset-4 type-label"
        >
          Tests / Import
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
        <span className="type-number text-xs px-1.5 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300">
          {errors} err
        </span>
      )}
      {prompt.latestVerdict && <VerdictBadge verdict={prompt.latestVerdict} />}
    </div>
  );
}

function VisibilityBadge({ isPublic }: { isPublic: boolean }) {
  return isPublic ? (
    <span className="type-label bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-md font-semibold">
      Public
    </span>
  ) : (
    <span className="type-label bg-bg-panel text-zinc-400 border border-white/10 px-2 py-0.5 rounded-md">
      Private
    </span>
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
        className={`inline-flex items-center gap-1.5 min-h-11 px-1 whitespace-nowrap tab-interactive type-label ${
          isActive ? 'text-zinc-100 font-semibold' : 'text-zinc-400 font-medium hover:text-zinc-200'
        }`}
      >
        {label}
        <Icon
          className={`w-3.5 h-3.5 ${isActive ? 'text-sky-400' : 'text-zinc-500'}`}
          strokeWidth={1.5}
        />
      </button>
    </TableHead>
  );
}

export function PromptRepositoriesList({ prompts }: { prompts: PromptWithStats[] }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'updatedAt',
    direction: 'desc',
  });

  const filteredPrompts = useMemo(() => {
    const filtered = prompts.filter((p) => {
      const query = searchQuery.toLowerCase();
      const matchesSearch =
        p.name.toLowerCase().includes(query) ||
        (p.description && p.description.toLowerCase().includes(query));

      if (!matchesSearch) return false;
      if (visibilityFilter === 'public') return p.isPublic;
      if (visibilityFilter === 'private') return !p.isPublic;
      return true;
    });

    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => comparePrompts(a, b, sort.key) * direction);
  }, [prompts, searchQuery, visibilityFilter, sort]);

  const publicCount = useMemo(() => prompts.filter((p) => p.isPublic).length, [prompts]);
  const privateCount = useMemo(() => prompts.filter((p) => !p.isPublic).length, [prompts]);

  const toggleSort = (key: SortKey) => {
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'updatedAt' ? 'desc' : 'asc' }
    );
  };

  const filterButtonClass = (isActive: boolean, activeClass: string) =>
    `min-h-11 px-3 rounded-lg font-semibold tab-interactive ${
      isActive ? activeClass : 'text-zinc-400 hover:text-zinc-200'
    }`;

  return (
    <div className="space-y-4 font-sans">
      {/* Search, filter, and view mode controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 panel border-white/10">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search prompts by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg pl-3.5 pr-16 py-2.5 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-h-11 min-w-11 px-2.5 type-label text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 type-label">
          <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setVisibilityFilter('all')}
              className={filterButtonClass(visibilityFilter === 'all', 'bg-blue-600 text-white')}
            >
              All ({prompts.length})
            </button>
            <button
              type="button"
              onClick={() => setVisibilityFilter('public')}
              className={filterButtonClass(
                visibilityFilter === 'public',
                'bg-emerald-500/15 text-emerald-300'
              )}
            >
              Public ({publicCount})
            </button>
            <button
              type="button"
              onClick={() => setVisibilityFilter('private')}
              className={filterButtonClass(
                visibilityFilter === 'private',
                'bg-bg-card text-zinc-100'
              )}
            >
              Private ({privateCount})
            </button>
          </div>

          <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              title="Table view"
              className={filterButtonClass(viewMode === 'table', 'bg-bg-card text-zinc-100')}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={filterButtonClass(viewMode === 'grid', 'bg-bg-card text-zinc-100')}
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* List content */}
      {filteredPrompts.length === 0 ? (
        <div className="text-center border border-white/10 rounded-xl bg-bg-card text-zinc-400 type-small space-y-3 py-12">
          <p className="text-zinc-400">No prompts match &ldquo;{searchQuery}&rdquo;</p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="min-h-11 px-3 text-sky-400 hover:text-sky-300 font-semibold underline cursor-pointer"
          >
            Clear search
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
                <TableHead className="p-4 type-label font-medium text-zinc-400 hidden md:table-cell h-auto">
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
                  label="Test suite"
                  sortKey="tests"
                  activeKey={sort.key}
                  direction={sort.direction}
                  onSort={toggleSort}
                  className="h-auto py-1"
                />
                <SortHeader
                  label="Visibility"
                  sortKey="isPublic"
                  activeKey={sort.key}
                  direction={sort.direction}
                  onSort={toggleSort}
                  className="h-auto py-1"
                />
                <TableHead className="p-4 pr-5 text-right type-label font-medium text-zinc-400 h-auto">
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
                  <TableCell className="p-4 pl-4 font-semibold text-zinc-100 whitespace-nowrap">
                    <Link
                      href={`/dashboard/prompts/${prompt.id}`}
                      className="hover:text-sky-400 tab-interactive inline-flex items-center min-h-11"
                    >
                      {prompt.name}
                    </Link>
                  </TableCell>
                  <TableCell className="p-4 text-zinc-400 max-w-xs truncate type-small hidden md:table-cell">
                    {prompt.description || '—'}
                  </TableCell>
                  <TableCell className="p-4 whitespace-nowrap">
                    <VersionBadge versionCount={prompt.versionCount} />
                  </TableCell>
                  <TableCell className="p-4 whitespace-nowrap">
                    <TestSuiteCell prompt={prompt} />
                  </TableCell>
                  <TableCell className="p-4 whitespace-nowrap">
                    <VisibilityBadge isPublic={prompt.isPublic} />
                  </TableCell>
                  <TableCell className="p-3 pr-5 text-right type-label whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/dashboard/prompts/${prompt.id}`}
                        className="inline-flex items-center min-h-11 px-3 rounded-lg bg-blue-600/15 text-blue-200 border border-blue-500/30 hover:bg-blue-600 hover:text-white font-semibold tab-interactive"
                      >
                        Open studio
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/edit`}
                        className="hidden lg:inline-flex items-center min-h-11 px-2.5 text-zinc-400 hover:text-zinc-100 tab-interactive"
                      >
                        Edit
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/diff`}
                        className="hidden lg:inline-flex items-center min-h-11 px-2.5 text-zinc-400 hover:text-zinc-100 tab-interactive"
                      >
                        Diff
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/tests`}
                        className="inline-flex items-center min-h-11 px-2.5 text-emerald-300 hover:text-emerald-200 tab-interactive font-semibold"
                      >
                        Evals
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
                className="panel border-white/10 p-5 flex flex-col justify-between space-y-4 transition-colors hover:border-white/20"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/dashboard/prompts/${prompt.id}`}
                      className="type-h3 text-zinc-100 hover:text-sky-400 tab-interactive truncate"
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
                  <div className="flex items-center justify-between gap-2">
                    <VisibilityBadge isPublic={prompt.isPublic} />
                    {prompt.latestVerdict && <VerdictBadge verdict={prompt.latestVerdict} />}
                  </div>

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
                      className="btn-secondary px-3"
                    >
                      Tests / Import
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
