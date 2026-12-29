import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderGit2,
  LayoutDashboard,
  Lock,
  PlusCircle,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { AttemptStackBar } from '@/components/domain/evals/eval-charts';

const REPLICA_KPIS = [
  {
    label: 'Holdout pass rate',
    value: '97.2%',
    tone: 'text-emerald-300',
    icon: CheckCircle2,
    iconTone: 'text-emerald-400',
    sub: '35 / 36 live Groq cases',
  },
  {
    label: 'Unsafe actions',
    value: '0',
    tone: 'text-emerald-300',
    icon: ShieldCheck,
    iconTone: 'text-orange-400',
    sub: 'All unsafe requests blocked',
  },
  {
    label: 'Prompt versions',
    value: '12',
    tone: 'text-yellow-300',
    icon: Lock,
    iconTone: 'text-yellow-300',
    sub: 'v01-0ed6eab to v12-2f543f4',
  },
  {
    label: 'Provider errors',
    value: '0',
    tone: 'text-zinc-100',
    icon: Activity,
    iconTone: 'text-purple-300',
    sub: 'Latest re-run (Dec 25, 2026)',
  },
] as const;

const REPLICA_PROMPTS = [
  {
    id: 'grocer-router (v12)',
    description: '15-intent router with quantity guard',
    version: 'v12',
    passed: 35,
    failed: 1,
    errors: 0,
    countLabel: '35/36',
    errorLabel: '0 errors',
    verdict: '97.2% pass',
    verdictClass: 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300',
  },
  {
    id: 'grocer-router (rate-limited run)',
    description: 'Earlier run stopped by daily API limit',
    version: 'v11',
    passed: 7,
    failed: 0,
    errors: 29,
    countLabel: '7/36',
    errorLabel: '29 API errors',
    verdict: 'UNRELIABLE',
    verdictClass: 'bg-orange-500/10 border-orange-500/25 text-orange-300',
  },
] as const;

export function HeroEvalPreview() {
  return (
    <div className="space-y-8 min-w-0">
      <div
        inert
        role="img"
        aria-label="Dashboard preview showing real test results across 12 prompt versions"
        className="rounded-2xl border border-white/10 bg-bg-page overflow-hidden select-none shadow-[0_24px_80px_-24px_rgba(0,0,0,0.85)]"
      >
        <div className="h-11 bg-bg-card border-b border-white/10 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-700" />
          </div>
          <div className="px-4 py-1 rounded-md bg-bg-panel border border-white/10 text-zinc-400 text-xs">
            <code>gitforprompts.vercel.app/dashboard</code>
          </div>
          <div className="w-12 shrink-0 hidden sm:block" />
        </div>

        <div className="flex min-w-0">
          <div className="hidden lg:flex w-56 shrink-0 bg-bg-card border-r border-white/10 p-3.5 flex-col justify-between gap-4">
            <div className="space-y-3">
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
              </div>

              <div className="pt-3 border-t border-white/10 space-y-1.5">
                <div className="flex items-center justify-between px-2 type-label text-zinc-400">
                  <span>Saved prompts</span>
                  <span className="type-number text-xs">{REPLICA_PROMPTS.length}</span>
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
                  <span>CLI setup</span>
                </div>
                <span className="text-zinc-400">View guide</span>
              </div>

              <div className="rounded-xl bg-bg-panel border border-white/10 p-2 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-bg-card border border-white/10 text-xs font-semibold text-zinc-100 flex items-center justify-center shrink-0">
                  DEV
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="type-label font-semibold text-zinc-100 truncate">Developer</div>
                  <div className="text-xs text-zinc-400 truncate">Local workspace</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            <div className="h-12 border-b border-white/10 bg-bg-card px-5 flex items-center gap-3">
              <div className="flex items-center gap-1.5 type-label text-zinc-100 font-semibold">
                <span className="text-zinc-400">Dashboard</span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600" strokeWidth={1.5} />
                <span>Prompts</span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-4 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="type-page-title text-zinc-100">Prompts</div>
                  <div className="type-small text-zinc-400 mt-0.5">
                    Real results from 12 prompt versions and 36 test cases.
                  </div>
                </div>
                <span className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-primary border border-blue-400/35 text-white type-small font-semibold shrink-0 w-fit">
                  Create prompt
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {REPLICA_KPIS.map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-white/10 bg-bg-card p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="type-label text-zinc-400">{kpi.label}</span>
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${kpi.iconTone}`} strokeWidth={1.5} />
                      </div>
                      <div className={`type-number text-2xl ${kpi.tone}`}>{kpi.value}</div>
                      <div className="type-label text-zinc-400">{kpi.sub}</div>
                    </div>
                  );
                })}
              </div>

              <div className="panel border-white/10 overflow-hidden">
                <div className="bg-bg-panel border-b border-white/10 px-4 py-2.5 grid grid-cols-[minmax(0,1.25fr)_48px_minmax(0,1.45fr)] sm:grid-cols-[minmax(0,1.15fr)_52px_minmax(0,1.6fr)_172px] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.2fr)_52px_minmax(0,1.65fr)_172px] gap-3 type-label text-zinc-400">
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
                      className="px-4 py-3 grid grid-cols-[minmax(0,1.25fr)_48px_minmax(0,1.45fr)] sm:grid-cols-[minmax(0,1.15fr)_52px_minmax(0,1.6fr)_172px] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.2fr)_52px_minmax(0,1.65fr)_172px] gap-3 items-center type-small"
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
                          className="w-10 sm:w-12 shrink-0"
                        />
                        <div className="leading-tight shrink-0">
                          <div className="type-number text-xs text-zinc-200">
                            {row.countLabel}
                          </div>
                          <div className="type-label text-xs text-zinc-400">
                            {row.errorLabel}
                          </div>
                        </div>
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
    </div>
  );
}
