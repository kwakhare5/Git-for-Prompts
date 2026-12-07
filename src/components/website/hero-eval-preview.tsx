import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  Key,
  LayoutDashboard,
  Lock,
  PlusCircle,
  Search,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { AttemptStackBar } from '@/components/domain/evals/eval-charts';

const REPLICA_KPIS = [
  {
    label: 'Pass rate (valid runs)',
    value: '84%',
    tone: 'text-emerald-300',
    icon: CheckCircle2,
    iconTone: 'text-emerald-400',
    sub: '96 / 114 valid runs',
  },
  {
    label: 'Judge agreement',
    value: '0.78',
    tone: 'text-emerald-300',
    icon: ShieldCheck,
    iconTone: 'text-orange-400',
    sub: 'Good (0.60–0.80)',
  },
  {
    label: 'Final test set',
    value: 'Clean',
    tone: 'text-emerald-300',
    icon: Lock,
    iconTone: 'text-yellow-300',
    sub: '0 runs used',
  },
  {
    label: 'Total runs and tokens',
    value: '460',
    tone: 'text-zinc-100',
    icon: Activity,
    iconTone: 'text-purple-300',
    sub: '64,280 tokens',
  },
] as const;

const REPLICA_PROMPTS = [
  {
    id: 'grocer-router',
    description: 'Turns free-form grocery notes into structured JSON orders',
    version: 'v10',
    passed: 32,
    failed: 6,
    errors: 0,
    verdict: 'WORSE',
    verdictClass: 'bg-red-500/10 border-red-500/25 text-red-300',
  },
  {
    id: 'cfpb-triage',
    description: 'Routes consumer finance complaints into product queues',
    version: 'v6',
    passed: 34,
    failed: 5,
    errors: 1,
    verdict: 'BETTER',
    verdictClass: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300',
  },
  {
    id: 'support-triage',
    description: 'Classifies billing tickets and drafts first-reply summaries',
    version: 'v4',
    passed: 30,
    failed: 7,
    errors: 0,
    verdict: "CAN'T TELL",
    verdictClass: 'bg-zinc-500/10 border-white/15 text-zinc-200',
  },
] as const;

const STUDIO_TABS = [
  { num: '1', name: 'Overview', detail: 'Versions & API snippet', tone: 'text-zinc-100' },
  { num: '2', name: 'Editor', detail: 'Prompt & model settings', tone: 'text-blue-300' },
  { num: '3', name: 'Diff', detail: 'Side-by-side comparison', tone: 'text-purple-300' },
  { num: '4', name: 'Tests', detail: 'Import, split & run N×', tone: 'text-emerald-300' },
  { num: '5', name: 'Compare', detail: '95% confidence verdict', tone: 'text-pink-300' },
  { num: '6', name: 'Judge Check', detail: 'Hand labels & κ score', tone: 'text-orange-300' },
  { num: '7', name: 'Bisect', detail: 'Isolate the bad edit', tone: 'text-yellow-300' },
] as const;

/**
 * Full-size inert replica of the real /dashboard workspace framed in a browser shell,
 * followed by a 7-tab studio navigation guide.
 */
export function HeroEvalPreview() {
  return (
    <div className="space-y-8 min-w-0">
      <div
        inert
        role="img"
        aria-label="Full-size preview of the Git for Prompts dashboard showing grocer-router, cfpb-triage, and support-triage evaluation metrics"
        className="rounded-2xl border border-white/10 bg-bg-page overflow-hidden select-none shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85)]"
      >
        {/* Browser Chrome */}
        <div className="h-11 bg-bg-card border-b border-white/10 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
          </div>
          <div className="px-4 py-1 rounded-md bg-bg-panel border border-white/10 text-zinc-400 text-xs">
            <code>gitforprompts.dev/dashboard</code>
          </div>
          <div className="w-12 shrink-0 hidden sm:block" />
        </div>

        {/* Exact /dashboard Shell Replica */}
        <div className="flex min-w-0">
          {/* Left DashboardSidebar (w-56) */}
          <div className="hidden lg:flex w-56 shrink-0 bg-bg-card border-r border-white/10 p-3.5 flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-6 h-6 rounded-md bg-bg-panel border border-white/10 flex items-center justify-center shrink-0">
                    <svg width="14" height="14" viewBox="0 0 32 32" aria-hidden="true">
                      <g
                        transform="translate(4, 4)"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <circle cx="12" cy="18" r="3" />
                        <circle cx="6" cy="6" r="3" />
                        <circle cx="18" cy="6" r="3" />
                        <path d="M18 9v2c0 1.7-1.3 3-3 3h-6c-1.7 0-3-1.3-3-3V9" />
                        <path d="M12 15V9" />
                      </g>
                    </svg>
                  </div>
                  <span className="text-sm font-semibold text-zinc-100 truncate">
                    Git for Prompts
                  </span>
                </div>
                <div className="w-8 h-8 rounded-lg bg-bg-panel border border-white/10 flex items-center justify-center text-zinc-400 shrink-0">
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                </div>
              </div>

              <div className="space-y-1 type-label">
                <div className="flex items-center gap-2.5 px-3 h-9 rounded-lg bg-primary text-primary-foreground font-semibold border border-blue-400/35">
                  <LayoutDashboard className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>Prompts</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 h-9 rounded-lg text-zinc-300">
                  <PlusCircle className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={1.5} />
                  <span>Create prompt</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 h-9 rounded-lg text-zinc-300">
                  <Key className="w-4 h-4 text-yellow-300 shrink-0" strokeWidth={1.5} />
                  <span>API keys</span>
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between px-2 type-label text-zinc-400">
                  <span>Saved prompts</span>
                  <span className="type-number text-xs">3</span>
                </div>
                {REPLICA_PROMPTS.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between px-2.5 h-8 rounded-lg type-small ${
                      idx === 0
                        ? 'bg-bg-panel text-zinc-100 border border-white/10 font-semibold'
                        : 'text-zinc-400'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <FolderGit2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          idx === 0 ? 'text-purple-300' : 'text-zinc-500'
                        }`}
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{item.id}</span>
                    </span>
                    <span className="type-number text-xs text-zinc-400 shrink-0 ml-2">
                      {item.version}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="p-2.5 rounded-xl bg-bg-panel border border-white/10 space-y-1 type-label">
                <div className="flex items-center gap-1.5 text-zinc-200">
                  <Terminal className="w-3.5 h-3.5 text-orange-400" strokeWidth={1.5} />
                  <span>CLI tool</span>
                </div>
                <code className="text-zinc-300 block truncate font-mono text-xs">
                  $ npx gitforprompts init
                </code>
              </div>

              <div className="rounded-xl bg-bg-panel border border-white/10 p-2 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-bg-card border border-white/10 text-xs font-semibold text-zinc-100 flex items-center justify-center shrink-0">
                  KW
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Karan</div>
                  <div className="text-xs text-zinc-400 truncate">Workspace</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right TopHeaderBar + Main Workspace */}
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="h-12 border-b border-white/10 bg-bg-card px-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 type-label text-zinc-100 font-semibold">
                <span className="text-zinc-400">Dashboard</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" strokeWidth={1.5} />
                <span>Prompts</span>
              </div>
              <div className="h-8 px-2.5 rounded-lg bg-bg-panel border border-white/10 text-zinc-400 inline-flex items-center gap-2 type-label">
                <Search className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Jump to...</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-bg-card border border-white/10 text-zinc-300">
                  ⌘K
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 min-w-0">
              {/* Page Title + Primary CTA */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="type-page-title text-zinc-100">Prompts</div>
                  <div className="type-small text-zinc-400 mt-0.5">
                    Versioned prompts, repeat runs, and regression checks.
                  </div>
                </div>
                <span className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-primary border border-blue-400/35 text-white type-small font-semibold shrink-0 w-fit">
                  Create prompt
                </span>
              </div>

              {/* 4-Card KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                {REPLICA_KPIS.map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-white/10 bg-bg-card p-4 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="type-label text-zinc-400 truncate">{kpi.label}</span>
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${kpi.iconTone}`} strokeWidth={1.5} />
                      </div>
                      <div className={`type-number text-2xl ${kpi.tone}`}>{kpi.value}</div>
                      <div className="type-label text-zinc-400 truncate">{kpi.sub}</div>
                    </div>
                  );
                })}
              </div>

              {/* Search + View Toolbar */}
              <div className="panel p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 h-9 rounded-lg bg-bg-panel border border-white/10 px-3 flex items-center type-small text-zinc-500">
                  Search prompts by name or description...
                </div>
                <div className="inline-flex items-center bg-bg-panel p-1 rounded-lg border border-white/10 type-label w-fit">
                  <span className="px-3 py-1 rounded-md bg-bg-card text-zinc-100 font-semibold">
                    Table
                  </span>
                  <span className="px-3 py-1 rounded-md text-zinc-400">Grid</span>
                </div>
              </div>

              {/* Full Prompt Repositories Table */}
              <div className="panel border-white/10 overflow-hidden">
                <div className="bg-bg-panel border-b border-white/10 px-4 py-2.5 grid grid-cols-[minmax(0,1.2fr)_48px_minmax(0,1.4fr)] sm:grid-cols-[minmax(0,1.15fr)_52px_minmax(0,1.45fr)_176px] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.35fr)_52px_minmax(0,1.45fr)_176px] gap-3 type-label text-zinc-400">
                  <div>Prompt name</div>
                  <div className="hidden md:block">Description</div>
                  <div>Version</div>
                  <div>Tests</div>
                  <div className="hidden sm:block text-right">Actions</div>
                </div>
                <div className="divide-y divide-white/10">
                  {REPLICA_PROMPTS.map((row) => (
                    <div
                      key={row.id}
                      className="px-4 py-3 grid grid-cols-[minmax(0,1.2fr)_48px_minmax(0,1.4fr)] sm:grid-cols-[minmax(0,1.15fr)_52px_minmax(0,1.45fr)_176px] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.35fr)_52px_minmax(0,1.45fr)_176px] gap-3 items-center type-small"
                    >
                      <div className="font-semibold text-zinc-100 truncate">{row.id}</div>
                      <div className="hidden md:block text-zinc-400 truncate">
                        {row.description}
                      </div>
                      <div>
                        <span className="bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md type-number text-xs">
                          {row.version}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 min-w-0">
                        <AttemptStackBar
                          passed={row.passed}
                          failed={row.failed}
                          errors={row.errors}
                          height={8}
                          className="w-12 sm:w-14 shrink-0"
                        />
                        <span className="type-number text-xs text-zinc-200 shrink-0">
                          {row.passed}/{row.passed + row.failed}
                        </span>
                        <span
                          className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold shrink-0 whitespace-nowrap ${row.verdictClass}`}
                        >
                          {row.verdict}
                        </span>
                      </div>
                      <div className="hidden sm:flex items-center justify-end gap-2 shrink-0 whitespace-nowrap">
                        <span className="h-8 px-2.5 rounded-lg bg-bg-panel border border-white/10 text-zinc-200 inline-flex items-center text-xs font-medium whitespace-nowrap">
                          Tests
                        </span>
                        <span className="h-8 px-3 rounded-lg bg-primary border border-blue-400/35 text-white inline-flex items-center text-xs font-semibold whitespace-nowrap">
                          Open studio
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Roomy 7-Tab Studio Guide */}
      <div className="panel border-white/10 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="type-h3 text-zinc-100">Inside each prompt — 7 studio tabs</span>
          <span className="type-small text-zinc-400">
            Click any prompt row above to step through the full workflow
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {STUDIO_TABS.map((tab) => (
            <div
              key={tab.num}
              className="rounded-xl bg-bg-panel border border-white/10 p-3.5 space-y-1.5 min-w-0"
            >
              <div className={`type-small font-semibold truncate ${tab.tone}`}>
                {tab.num}. {tab.name}
              </div>
              <p className="type-label text-zinc-400 leading-snug">{tab.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
