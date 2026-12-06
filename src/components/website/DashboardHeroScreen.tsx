'use client';

import React, { useEffect, useRef, useState } from 'react';
import { DashboardSidebar, DashboardShell } from '@/components/layout/dashboard-sidebar';
import { TopHeaderBar } from '@/components/layout/top-header-bar';
import { DashboardOverview } from '@/components/domain/dashboard/dashboard-overview';
import { DEMO_PROMPTS } from './hero-preview/types';

const DESKTOP_FRAME = { width: 1440, height: 900 };
const MOBILE_FRAME = { width: 390, height: 844 };

function buildDemoStats() {
  const totalVersions = DEMO_PROMPTS.reduce((sum, prompt) => sum + prompt.versionCount, 0);
  const totalPassed = DEMO_PROMPTS.reduce((sum, prompt) => sum + prompt.testsPassed, 0);
  const totalTests = DEMO_PROMPTS.reduce((sum, prompt) => sum + prompt.testsTotal, 0);
  return {
    totalPrompts: DEMO_PROMPTS.length,
    totalVersions,
    avgPassRate: totalTests > 0 ? `${Math.round((totalPassed / totalTests) * 100)}%` : '—',
    totalKeys: 2,
  };
}

const DEMO_STATS = buildDemoStats();

/**
 * Landing preview of the studio. Renders the real dashboard shell and
 * overview components with demo data inside a fixed viewport canvas
 * (1440×900 on desktop, 390×844 on phones) and scales the canvas to the
 * available width so the replica never stretches.
 */
export function DashboardHeroScreen() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ scale: 1, height: DESKTOP_FRAME.height, width: DESKTOP_FRAME.width });
  const [isDesktop, setIsDesktop] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const desktopQuery = window.matchMedia('(min-width: 768px)');
    const measure = () => {
      const desktop = desktopQuery.matches;
      const frame = desktop ? DESKTOP_FRAME : MOBILE_FRAME;
      const scale = Math.min(1, container.clientWidth / frame.width);
      setLayout({ scale, height: frame.height * scale, width: frame.width });
      setIsDesktop(desktop);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    desktopQuery.addEventListener('change', measure);

    return () => {
      observer.disconnect();
      desktopQuery.removeEventListener('change', measure);
    };
  }, []);

  return (
    <section className="section-shell mt-6 mb-4">
      <div className="panel overflow-hidden">
        {/* Frame chrome: real URL, honest demo label */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800/90 bg-bg-page px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            </div>
            <span className="type-small text-zinc-500 truncate">
              gitforprompts.vercel.app/dashboard
            </span>
          </div>
          <span className="type-small text-zinc-500 shrink-0">Demo data</span>
        </div>

        {/* Fixed viewport canvas, scaled to fit */}
        <div
          ref={containerRef}
          className="relative w-full overflow-hidden bg-bg-page"
          style={{ height: layout.height }}
        >
          <div
            className="origin-top-left"
            style={{
              width: layout.width,
              height: isDesktop ? DESKTOP_FRAME.height : MOBILE_FRAME.height,
              transform: `scale(${layout.scale})`,
            }}
            aria-label="Preview of the Git for Prompts dashboard with demo data"
          >
            <DashboardShell prompts={DEMO_PROMPTS}>
              <div className="flex h-full bg-bg-page text-zinc-100 font-sans">
                <div className="hidden md:flex shrink-0">
                  <DashboardSidebar prompts={DEMO_PROMPTS} isDemo={true} activePath="/dashboard" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
                  <TopHeaderBar pathnameOverride="/dashboard" />
                  <div className="flex-1 overflow-hidden p-4 md:p-6">
                    <DashboardOverview
                      prompts={DEMO_PROMPTS}
                      stats={DEMO_STATS}
                      createHref="/dashboard/new"
                      titleTag="p"
                    />
                  </div>
                </div>
              </div>
            </DashboardShell>
          </div>
        </div>
      </div>
    </section>
  );
}
