'use client';

import React, { useEffect, useRef, useState } from 'react';
import { DashboardSidebar, DashboardShell } from '@/components/layout/dashboard-sidebar';
import { TopHeaderBar } from '@/components/layout/top-header-bar';
import { DashboardOverview } from '@/components/domain/dashboard/dashboard-overview';
import type { PromptWithStats } from '@/components/domain/dashboard/prompt-repositories-list';

const DESKTOP_FRAME = { width: 1440, height: 900 };
const MOBILE_FRAME = { width: 390, height: 844 };

/**
 * Exactly what the local sample account holds after "Initialize starter
 * bundle" plus a few realistic neighbours, so every list state appears:
 * public/private, with/without evals, and a spread of versions.
 */
const DEMO_PROMPTS: PromptWithStats[] = [
  {
    id: 'demo-1',
    name: 'code-reviewer-v3',
    description: 'Senior Automated Code Reviewer & Static Analysis Engine.',
    versionCount: 1,
    testsPassed: 0,
    testsTotal: 0,
    isPublic: false,
    updatedAt: '2026-12-06T21:30:00.000Z',
  },
  {
    id: 'demo-2',
    name: 'support-triage-agent',
    description: 'Classifies inbound support tickets and drafts a first reply with refund guardrails.',
    versionCount: 6,
    testsPassed: 22,
    testsTotal: 24,
    isPublic: true,
    updatedAt: '2026-12-06T19:30:00.000Z',
  },
  {
    id: 'demo-3',
    name: 'release-notes-writer',
    description: 'Turns merged pull requests into grouped release notes.',
    versionCount: 2,
    testsPassed: 0,
    testsTotal: 0,
    isPublic: false,
    updatedAt: '2026-12-04T18:30:00.000Z',
  },
  {
    id: 'demo-4',
    name: 'sql-optimizer',
    description: 'Rewrites slow Postgres queries with EXPLAIN-aware suggestions.',
    versionCount: 1,
    testsPassed: 8,
    testsTotal: 9,
    isPublic: false,
    updatedAt: '2026-12-02T22:30:00.000Z',
  },
];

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
 * (1440×900 on desktop, 390×844 on phones), scaled to the available width.
 * The canvas is inert: it is a picture of the product, not a sandbox.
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
            role="img"
            aria-label="Preview of the Git for Prompts dashboard showing example prompt repositories"
            inert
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
