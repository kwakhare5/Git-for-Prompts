'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';

export interface PromptWithStats {
  id: string;
  name: string;
  description: string | null;
  versionCount: number;
  testsPassed: number;
  testsTotal: number;
  isPublic: boolean;
  updatedAt?: Date | string;
}

type VisibilityFilter = 'all' | 'public' | 'private';
type ViewMode = 'table' | 'grid';
type SortKey = 'name' | 'versionCount' | 'tests' | 'isPublic' | 'updatedAt';
type SortDirection = 'asc' | 'desc';

function passRatio(prompt: PromptWithStats): number {
  if (prompt.testsTotal === 0) return -1;
  return prompt.testsPassed / prompt.testsTotal;
}

function updatedTime(prompt: PromptWithStats): number {
  if (!prompt.updatedAt) return 0;
  const value = prompt.updatedAt instanceof Date ? prompt.updatedAt.getTime() : Date.parse(prompt.updatedAt);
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
    <span className="bg-zinc-100/10 text-zinc-100 border border-zinc-800 px-2 py-0.5 rounded-md type-label type-number">
      v{versionCount}
    </span>
  );
}

function TestSuiteBadge({ prompt }: { prompt: PromptWithStats }) {
  if (prompt.testsTotal === 0) {
    return <span className="text-zinc-500 type-label">No evals</span>;
  }
  return (
    <span className="text-emerald-300 font-semibold bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md type-label type-number">
      {prompt.testsPassed}/{prompt.testsTotal} ({Math.round((prompt.testsPassed / prompt.testsTotal) * 100)}%)
    </span>
  );
}

function VisibilityBadge({ isPublic }: { isPublic: boolean }) {
  return isPublic ? (
    <span className="type-label bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-md font-semibold">
      Public
    </span>
  ) : (
    <span className="type-label bg-bg-panel text-zinc-400 border border-zinc-800/60 px-2 py-0.5 rounded-md">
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
    <th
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
        <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-blue-300' : 'text-zinc-600'}`} strokeWidth={1.5} />
      </button>
    </th>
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
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 panel">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Search prompts by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-11 bg-bg-page border border-zinc-800 rounded-lg px-3.5 py-2.5 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/50 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-8 px-1.5 type-label text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 type-label">
          <div className="flex items-center bg-bg-page p-1 rounded-lg border border-zinc-800">
            <button
              onClick={() => setVisibilityFilter('all')}
              className={filterButtonClass(visibilityFilter === 'all', 'bg-blue-500/15 text-blue-200')}
            >
              All ({prompts.length})
            </button>
            <button
              onClick={() => setVisibilityFilter('public')}
              className={filterButtonClass(visibilityFilter === 'public', 'bg-emerald-500/15 text-emerald-300')}
            >
              Public ({publicCount})
            </button>
            <button
              onClick={() => setVisibilityFilter('private')}
              className={filterButtonClass(visibilityFilter === 'private', 'bg-bg-panel text-zinc-100')}
            >
              Private ({privateCount})
            </button>
          </div>

          <div className="flex items-center bg-bg-page p-1 rounded-lg border border-zinc-800">
            <button
              onClick={() => setViewMode('table')}
              title="Table view"
              className={filterButtonClass(viewMode === 'table', 'bg-bg-panel text-zinc-100')}
            >
              Table
            </button>
            <button
              onClick={() => setViewMode('grid')}
              title="Grid view"
              className={filterButtonClass(viewMode === 'grid', 'bg-bg-panel text-zinc-100')}
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* List content */}
      {filteredPrompts.length === 0 ? (
        <div className="text-center border border-zinc-800/90 rounded-xl bg-bg-card text-zinc-400 type-small space-y-3 py-12">
          <p className="text-zinc-400">No prompts match &ldquo;{searchQuery}&rdquo;</p>
          <button
            onClick={() => setSearchQuery('')}
            className="min-h-11 px-2 text-blue-300 hover:text-blue-200 font-semibold underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left type-small">
              <thead className="bg-bg-panel border-b border-zinc-800/90">
                <tr>
                  <SortHeader label="Prompt name" sortKey="name" activeKey={sort.key} direction={sort.direction} onSort={toggleSort} className="pl-4" />
                  <th className="p-4 type-label font-medium text-zinc-400 hidden md:table-cell">Description</th>
                  <SortHeader label="Version" sortKey="versionCount" activeKey={sort.key} direction={sort.direction} onSort={toggleSort} />
                  <SortHeader label="Test suite" sortKey="tests" activeKey={sort.key} direction={sort.direction} onSort={toggleSort} />
                  <SortHeader label="Visibility" sortKey="isPublic" activeKey={sort.key} direction={sort.direction} onSort={toggleSort} />
                  <th className="p-4 pr-5 text-right type-label font-medium text-zinc-400">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 font-sans">
                {filteredPrompts.map((prompt) => (
                  <tr key={prompt.id} className="hover:bg-bg-panel/60 transition-colors">
                    <td className="p-4 pl-4 font-semibold text-zinc-100 whitespace-nowrap">
                      <Link
                        href={`/dashboard/prompts/${prompt.id}`}
                        className="hover:text-blue-300 tab-interactive"
                      >
                        {prompt.name}
                      </Link>
                    </td>
                    <td className="p-4 text-zinc-400 max-w-xs truncate type-small hidden md:table-cell">
                      {prompt.description || '—'}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <VersionBadge versionCount={prompt.versionCount} />
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <TestSuiteBadge prompt={prompt} />
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <VisibilityBadge isPublic={prompt.isPublic} />
                    </td>
                    <td className="p-3 pr-5 text-right type-label whitespace-nowrap">
                      <Link
                        href={`/dashboard/prompts/${prompt.id}`}
                        className="inline-flex items-center min-h-11 px-3 rounded-lg bg-blue-500/10 text-blue-200 border border-blue-500/25 hover:bg-blue-500/20 font-semibold tab-interactive"
                      >
                        Open studio
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/edit`}
                        className="hidden lg:inline-flex items-center min-h-11 px-2 text-zinc-400 hover:text-zinc-200 tab-interactive"
                      >
                        Edit
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/diff`}
                        className="hidden lg:inline-flex items-center min-h-11 px-2 text-zinc-400 hover:text-zinc-200 tab-interactive"
                      >
                        Diff
                      </Link>
                      <Link
                        href={`/dashboard/prompts/${prompt.id}/tests`}
                        className="inline-flex items-center min-h-11 px-2 text-emerald-300 hover:text-emerald-200 tab-interactive font-semibold"
                      >
                        Evals
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 font-sans">
          {filteredPrompts.map((prompt) => (
            <div
              key={prompt.id}
              className="panel p-5 flex flex-col justify-between space-y-4 transition-colors hover:border-zinc-700"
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

              <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <VisibilityBadge isPublic={prompt.isPublic} />
                  {prompt.testsTotal > 0 ? (
                    <span className="type-label type-number text-emerald-300">
                      {Math.round((prompt.testsPassed / prompt.testsTotal) * 100)}% pass
                    </span>
                  ) : (
                    <span className="type-label text-zinc-500">No evals</span>
                  )}
                </div>

                <Link href={`/dashboard/prompts/${prompt.id}`} className="btn-primary btn-interactive">
                  Open studio
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
