'use client';

import React, { useState } from 'react';
import { TerminalIcon } from '@/components/website/ui-tokens';
import { HeroOverviewView } from './hero-preview/hero-overview-view';
import { HeroDetailView } from './hero-preview/hero-detail-view';

export function DashboardHeroReplica() {
  const [activeView, setActiveView] = useState<'list' | 'detail'>('list');

  const content =
    activeView === 'list' ? (
      <HeroOverviewView />
    ) : (
      <HeroDetailView onBackToList={() => setActiveView('list')} />
    );

  return (
    <div className="rounded-2xl border border-zinc-800/90 bg-bg-card overflow-hidden font-sans">
      <div className="bg-bg-page text-zinc-300 px-4 py-3 flex items-center justify-between text-xs font-mono border-b border-zinc-800/90">
        <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-bg-panel border border-zinc-800/60 text-zinc-200">
          <TerminalIcon className="w-3.5 h-3.5 text-blue-300" />
          <span>Workspace Studio · Git for Prompts</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] bg-bg-panel text-zinc-400 px-2.5 py-0.5 rounded-lg border border-zinc-800/60 font-mono">
            gitforprompts
          </span>
        </div>
      </div>

      {content}
    </div>
  );
}
