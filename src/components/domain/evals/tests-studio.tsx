'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Play,
  Plus,
  Scissors,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  parseTestCasesImport,
  selectLatestAttempts,
  summarizeAttempts,
  type Attempt,
  type EvaluationSummary,
  type TestCase,
  type TestSplit,
  type Version,
} from '@gfp/core';
import {
  bulkImportTestCases,
  createTestCase,
  deleteTestCase,
  splitTestCases,
} from '@/lib/actions/test-cases';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';
import { AttemptStackBar } from './eval-charts';
import {
  CostDurationSummary,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  formatDurationMs,
  formatPercent,
  formatTokensCount,
} from './eval-ui';

type RunStreamEvent =
  | { type: 'start'; total: number; versionId: string; split: TestSplit; runsPerCase: number }
  | { type: 'attempt'; completed: number; total: number; attempt: Attempt }
  | {
      type: 'done';
      summary: EvaluationSummary<Attempt>;
      heldOutWarning: boolean;
      heldOutRunCount: number;
    };

interface TestsStudioProps {
  promptId: string;
  versions: Version[];
  initialTestCases: TestCase[];
  initialAttemptsByVersion: Record<string, Attempt[]>;
  initialHeldOutRunCount: number;
  initialVersionId: string;
  defaultProviders: EvalProviderConfig;
}

function AttemptStatusBadge({ status }: { status: Attempt['status'] }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 text-xs font-semibold">
        Pass
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 text-xs font-semibold">
        Fail
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 text-xs font-semibold">
      Error
    </span>
  );
}

function SplitBadge({ split }: { split: TestSplit }) {
  if (split === 'held_out') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 text-xs font-medium">
        held-out
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-blue-500/10 border-blue-500/20 text-blue-300 text-xs font-medium">
      dev
    </span>
  );
}

export function TestsStudio({
  promptId,
  versions,
  initialTestCases,
  initialAttemptsByVersion,
  initialHeldOutRunCount,
  initialVersionId,
  defaultProviders,
}: TestsStudioProps) {
  const router = useRouter();
  const [testCases, setTestCases] = useState<TestCase[]>(initialTestCases);
  const [syncedInitialTestCases, setSyncedInitialTestCases] = useState<TestCase[]>(initialTestCases);
  if (syncedInitialTestCases !== initialTestCases) {
    setSyncedInitialTestCases(initialTestCases);
    setTestCases(initialTestCases);
  }
  const [attemptsByVersion, setAttemptsByVersion] = useState<Record<string, Attempt[]>>(
    initialAttemptsByVersion
  );
  const [heldOutRunCount, setHeldOutRunCount] = useState(initialHeldOutRunCount);

  const [selectedVersionId, setSelectedVersionId] = useState(initialVersionId);
  const [split, setSplit] = useState<TestSplit>('dev');
  const [runsPerCase, setRunsPerCase] = useState<number>(DEFAULT_RUNS_PER_CASE);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});

  // Streaming run state
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [liveAttempts, setLiveAttempts] = useState<Attempt[] | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Add / Import / Split / Delete UI state
  const [activeForm, setActiveForm] = useState<'none' | 'create' | 'import'>('none');
  const [caseName, setCaseName] = useState('');
  const [inputText, setInputText] = useState('');
  const [expectedCriteria, setExpectedCriteria] = useState('');
  const [importText, setImportText] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedCaseIds, setExpandedCaseIds] = useState<Record<string, boolean>>({});
  const [isMutating, startTransition] = useTransition();

  const devCases = useMemo(() => testCases.filter((tc) => tc.split === 'dev'), [testCases]);
  const heldOutCases = useMemo(
    () => testCases.filter((tc) => tc.split === 'held_out'),
    [testCases]
  );
  const hasBeenSplit = heldOutCases.length > 0;
  const activeCases = split === 'held_out' ? heldOutCases : devCases;

  const importPreview = useMemo(() => {
    if (!importText.trim()) return { items: null, error: null };
    try {
      const items = parseTestCasesImport(importText);
      return { items, error: null };
    } catch (err) {
      return {
        items: null,
        error: err instanceof Error ? err.message : 'Unable to parse import',
      };
    }
  }, [importText]);

  const displayedSummary = useMemo(() => {
    const activeCaseIds = new Set(activeCases.map((tc) => tc.id));
    if (liveAttempts !== null) {
      return summarizeAttempts(
        selectedVersionId,
        activeCases,
        liveAttempts.filter((a) => activeCaseIds.has(a.testCaseId)),
        runsPerCase
      );
    }

    const stored = (attemptsByVersion[selectedVersionId] ?? []).filter((a) =>
      activeCaseIds.has(a.testCaseId)
    );
    const latest = selectLatestAttempts(stored, runsPerCase);
    return summarizeAttempts(selectedVersionId, activeCases, latest, runsPerCase);
  }, [activeCases, attemptsByVersion, liveAttempts, runsPerCase, selectedVersionId]);

  function toggleCaseExpanded(id: string) {
    setExpandedCaseIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleRunEval() {
    if (!selectedVersionId || activeCases.length === 0 || isRunning) return;

    setRunError(null);
    setActionError(null);
    setActionSuccess(null);
    setIsRunning(true);
    setLiveAttempts([]);
    setProgress({ completed: 0, total: activeCases.length * runsPerCase });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await consumeNdjsonStream<RunStreamEvent>(
        '/api/evals/run',
        {
          promptId,
          versionId: selectedVersionId,
          split,
          runsPerCase,
          ...overrides,
        },
        (event) => {
          if (event.type === 'start') {
            setProgress({ completed: 0, total: event.total });
          } else if (event.type === 'attempt') {
            setProgress({ completed: event.completed, total: event.total });
            setLiveAttempts((prev) => [...(prev ?? []), event.attempt]);
            setAttemptsByVersion((prev) => ({
              ...prev,
              [selectedVersionId]: [...(prev[selectedVersionId] ?? []), event.attempt],
            }));
          } else if (event.type === 'done') {
            setLiveAttempts(null);
            if (event.heldOutRunCount > 0) {
              setHeldOutRunCount(event.heldOutRunCount);
            }
            router.refresh();
          }
        },
        controller.signal
      );
    } catch (err) {
      if (isAbortError(err)) {
        setRunError('Evaluation run cancelled. Completed attempts were saved.');
      } else {
        setRunError(err instanceof Error ? err.message : 'Evaluation run failed');
      }
      setLiveAttempts(null);
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  }

  function handleCancelRun() {
    abortRef.current?.abort();
  }

  function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      try {
        const created = await createTestCase({
          promptId,
          name: caseName.trim(),
          inputText: inputText.trim(),
          expectedCriteria: expectedCriteria.trim(),
        });
        setTestCases((prev) => [...prev, created]);
        setCaseName('');
        setInputText('');
        setExpectedCriteria('');
        setActiveForm('none');
        setActionSuccess(`Added "${created.name}" to dev split.`);
        router.refresh();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to create test case');
      }
    });
  }

  function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (!importPreview.items || importPreview.items.length === 0) {
      setActionError(importPreview.error ?? 'Paste JSON or CSV test cases first.');
      return;
    }

    const items = importPreview.items;
    startTransition(async () => {
      try {
        const created = await bulkImportTestCases({
          promptId,
          testCases: items,
        });
        setTestCases((prev) => [...prev, ...created]);
        setImportText('');
        setActiveForm('none');
        setActionSuccess(`Imported ${created.length} test cases to dev split.`);
        router.refresh();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to import test cases');
      }
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    e.target.value = '';
  }

  function handleSplitCases() {
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      try {
        const result = await splitTestCases({ promptId });
        const devCount = result.devCount;
        const heldCount = result.heldOutCount;
        setActionSuccess(
          `Split ${result.total} test cases: ${devCount} dev and ${heldCount} held-out.`
        );
        router.refresh();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to split test cases');
      }
    });
  }

  function handleDeleteCase(testCaseId: string) {
    setActionError(null);
    setActionSuccess(null);

    startTransition(async () => {
      try {
        await deleteTestCase({ testCaseId });
        setTestCases((prev) => prev.filter((tc) => tc.id !== testCaseId));
        setConfirmDeleteId(null);
        router.refresh();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to delete test case');
      }
    });
  }

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-6 font-sans">
      <HeldOutWarningBanner count={heldOutRunCount} />

      {/* Repeat-run Evaluation Launcher */}
      <section className="panel border-white/10 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Repeat-Run Evaluation</h2>
            <p className="type-small text-zinc-400">
              Run each test case N times to measure consistency. Judge errors stay isolated as
              errors, never fake failures.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={handleCancelRun}
                className="btn-danger btn-interactive"
              >
                <Square className="w-4 h-4" strokeWidth={1.5} />
                <span>Stop run</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRunEval}
                disabled={versions.length === 0 || activeCases.length === 0}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  Run {runsPerCase}x on {split === 'held_out' ? 'Held-out' : 'Dev'} (
                  {activeCases.length * runsPerCase} calls)
                </span>
              </button>
            )}
          </div>
        </div>

        {versions.length === 0 ? (
          <div className="border-t border-white/10 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="type-small text-zinc-400">
              Save at least one prompt version before running evaluations.
            </p>
            <Link href={`/dashboard/prompts/${promptId}/edit`} className="btn-secondary">
              Create first version
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/10 pt-4">
            <label className="space-y-1.5 block">
              <span className="type-label text-zinc-400 block">Target version</span>
              <select
                aria-label="Target version"
                value={selectedVersionId}
                disabled={isRunning}
                onChange={(e) => {
                  setSelectedVersionId(e.target.value);
                  setLiveAttempts(null);
                }}
                className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatVersionLabel(v)}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="type-label text-zinc-400 block">Dataset split</span>
              <div className="grid grid-cols-2 bg-bg-panel p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => {
                    setSplit('dev');
                    setLiveAttempts(null);
                  }}
                  className={`min-h-11 px-3 rounded-md type-label font-semibold tab-interactive ${
                    split === 'dev'
                      ? 'bg-blue-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Dev ({devCases.length})
                </button>
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => {
                    setSplit('held_out');
                    setLiveAttempts(null);
                  }}
                  className={`min-h-11 px-3 rounded-md type-label font-semibold tab-interactive ${
                    split === 'held_out'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  Held-out ({heldOutCases.length})
                </button>
              </div>
            </div>

            <label className="space-y-1.5 block">
              <span className="type-label text-zinc-400 block">Runs per case (N)</span>
              <input
                aria-label="Runs per case"
                type="number"
                min={1}
                max={20}
                value={runsPerCase}
                disabled={isRunning}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    setRunsPerCase(Math.max(1, Math.min(20, parsed)));
                  }
                }}
                className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small font-mono tabular-nums text-zinc-100 focus:outline-none focus:border-blue-500/60"
              />
            </label>
          </div>
        )}

        {split === 'held_out' && heldOutRunCount >= 1 && (
          <Alert className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-300" strokeWidth={1.5} />
            <AlertDescription className="type-small text-amber-200">
              Caution: this prompt already has {heldOutRunCount} logged held-out run
              {heldOutRunCount === 1 ? '' : 's'}. Running held-out again risks overfitting to your
              verification set.
            </AlertDescription>
          </Alert>
        )}

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
        />

        {progress && isRunning && (
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between type-small">
              <span className="text-zinc-300">Running evaluation attempts...</span>
              <span className="type-number text-xs text-sky-400 font-semibold">
                {progress.completed} / {progress.total} ({progressPct}%)
              </span>
            </div>
            <Progress
              value={progressPct}
              className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-blue-600"
            />
          </div>
        )}

        {runError && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{runError}</AlertDescription>
          </Alert>
        )}

        {/* Summary metrics */}
        {displayedSummary.totalAttempts > 0 && (
          <div className="border-t border-white/10 pt-4 space-y-4">
            {displayedSummary.unreliable && (
              <Alert className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200">
                <AlertTriangle className="w-5 h-5 text-amber-300" strokeWidth={1.5} />
                <AlertTitle className="type-small font-semibold text-amber-200">
                  UNRELIABLE — more than 10% of attempts errored
                </AlertTitle>
                <AlertDescription className="type-small text-amber-300/90 mt-1">
                  {displayedSummary.errorCount} of {displayedSummary.totalAttempts} attempts errored
                  ({formatPercent(displayedSummary.errorRate)}). Fix provider or judge errors before
                  trusting this pass rate.
                </AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <AttemptStackBar
                passed={displayedSummary.passedCount}
                failed={displayedSummary.failedCount}
                errors={displayedSummary.errorCount}
                height={10}
              />
              <div className="flex flex-wrap items-center gap-4 type-number text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Pass {displayedSummary.passedCount}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Fail {displayedSummary.failedCount}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  Error {displayedSummary.errorCount}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-lg border border-white/10 bg-white/10 overflow-hidden">
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Pass rate (excl. errors)</div>
                <div className="type-number text-2xl text-emerald-300 mt-1">
                  {formatPercent(displayedSummary.passRate)}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Passed / Failed</div>
                <div className="type-number text-2xl text-zinc-100 mt-1">
                  {displayedSummary.passedCount} / {displayedSummary.failedCount}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Judge / exec errors</div>
                <div
                  className={`type-number text-2xl mt-1 ${
                    displayedSummary.errorCount > 0 ? 'text-amber-300' : 'text-zinc-100'
                  }`}
                >
                  {displayedSummary.errorCount} of {displayedSummary.totalAttempts}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Tokens &amp; time</div>
                <div className="type-number text-xs text-zinc-200 mt-2">
                  {formatTokensCount(displayedSummary.totalTokensIn)} in /{' '}
                  {formatTokensCount(displayedSummary.totalTokensOut)} out
                </div>
                <div className="type-number text-xs text-zinc-400 mt-0.5">
                  {formatDurationMs(displayedSummary.totalDurationMs)}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Test Case Management Toolbar + Forms */}
      <section className="panel border-white/10 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">
              Test Cases ({activeCases.length} in {split === 'held_out' ? 'held-out' : 'dev'})
            </h2>
            <p className="type-small text-zinc-400">
              {hasBeenSplit
                ? `Split locked (${devCases.length} dev · ${heldOutCases.length} held-out). New cases default to dev.`
                : 'All test cases start in dev. Split 50/50 once before final tuning.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveForm((prev) => (prev === 'create' ? 'none' : 'create'))}
              className="btn-secondary btn-interactive"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Add case</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveForm((prev) => (prev === 'import' ? 'none' : 'import'))}
              className="btn-secondary btn-interactive"
            >
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Import JSON / CSV</span>
            </button>
            {!hasBeenSplit && (
              <button
                type="button"
                disabled={testCases.length < 2 || isMutating}
                onClick={handleSplitCases}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Scissors className="w-4 h-4" strokeWidth={1.5} />
                <span>50/50 Split</span>
              </button>
            )}
          </div>
        </div>

        {actionError && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{actionError}</AlertDescription>
          </Alert>
        )}
        {actionSuccess && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 type-small text-emerald-200">
            {actionSuccess}
          </div>
        )}

        {activeForm === 'create' && (
          <form onSubmit={handleCreateCase} className="border-t border-white/10 pt-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5 block md:col-span-2">
                <span className="type-label text-zinc-300 block">Case name</span>
                <input
                  type="text"
                  required
                  value={caseName}
                  onChange={(e) => setCaseName(e.target.value)}
                  placeholder="e.g. Mixed units order"
                  className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3.5 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="type-label text-zinc-300 block">Input text</span>
                <textarea
                  required
                  rows={4}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="2 kg onions and a litre of milk"
                  className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="type-label text-zinc-300 block">Expected criteria</span>
                <textarea
                  required
                  rows={4}
                  value={expectedCriteria}
                  onChange={(e) => setExpectedCriteria(e.target.value)}
                  placeholder="JSON listing onions (2 kg) and milk (1 L) with valid SKUs"
                  className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveForm('none')}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="btn-primary btn-interactive disabled:opacity-50"
              >
                {isMutating ? 'Saving...' : 'Save test case'}
              </button>
            </div>
          </form>
        )}

        {activeForm === 'import' && (
          <form onSubmit={handleImportSubmit} className="border-t border-white/10 pt-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="type-small text-zinc-400">
                Paste JSON array or CSV (
                <span className="font-mono text-xs text-zinc-300">name,input,criteria</span>) or
                upload a <span className="font-mono text-xs text-zinc-300">.json</span> /{' '}
                <span className="font-mono text-xs text-zinc-300">.csv</span> file.
              </p>
              <label className="btn-secondary cursor-pointer shrink-0">
                <Upload className="w-4 h-4" strokeWidth={1.5} />
                <span>Choose file</span>
                <input
                  type="file"
                  accept=".json,.csv,application/json,text/csv"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <textarea
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`[\n  { "name": "Order 1", "inputText": "2 kg onions", "expectedCriteria": "Returns onions quantity 2 kg" }\n]`}
              className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
            />

            {importPreview.error && (
              <p className="type-small text-rose-300">{importPreview.error}</p>
            )}
            {importPreview.items && (
              <p className="type-small text-emerald-300">
                Parsed {importPreview.items.length} valid test cases ready to import.
              </p>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveForm('none')}
                className="btn-ghost"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating || !importPreview.items}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isMutating ? 'Importing...' : `Import ${importPreview.items?.length ?? 0} cases`}
              </button>
            </div>
          </form>
        )}

        {/* Per-case list */}
        {activeCases.length === 0 ? (
          <div className="border-t border-white/10 pt-8 pb-4 text-center space-y-3">
            <p className="type-small text-zinc-400">
              {testCases.length === 0
                ? 'No test cases yet. Add a case manually or import a JSON/CSV dataset to start evaluating.'
                : `No test cases in the ${split === 'held_out' ? 'held-out' : 'dev'} split yet.`}
            </p>
            {testCases.length === 0 && (
              <button
                type="button"
                onClick={() => setActiveForm('import')}
                className="btn-primary btn-interactive"
              >
                <Upload className="w-4 h-4" strokeWidth={1.5} />
                <span>Import test cases</span>
              </button>
            )}
          </div>
        ) : (
          <div className="border-t border-white/10 divide-y divide-white/10">
            {displayedSummary.cases.map((caseSummary) => {
              const tc = activeCases.find((item) => item.id === caseSummary.testCaseId);
              if (!tc) return null;

              const isExpanded = Boolean(expandedCaseIds[tc.id]);
              const validCount = caseSummary.passed + caseSummary.failed;
              const isConfirmingDelete = confirmDeleteId === tc.id;

              return (
                <div key={tc.id} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleCaseExpanded(tc.id)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 min-h-11 py-1 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown
                          className="w-4 h-4 text-zinc-400 shrink-0 mt-1"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <ChevronRight
                          className="w-4 h-4 text-zinc-400 shrink-0 mt-1"
                          strokeWidth={1.5}
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="type-small font-semibold text-zinc-100">
                            {tc.name}
                          </span>
                          <SplitBadge split={tc.split} />
                        </div>
                        <p className="type-small text-zinc-400 line-clamp-1">{tc.inputText}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0 pl-6 sm:pl-0">
                      {caseSummary.total > 0 ? (
                        <div className="flex items-center gap-2.5">
                          <AttemptStackBar
                            passed={caseSummary.passed}
                            failed={caseSummary.failed}
                            errors={caseSummary.errors}
                            height={8}
                            className="w-24 hidden sm:block"
                          />
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-md border font-mono text-xs font-semibold tabular-nums ${
                              validCount === 0
                                ? 'bg-zinc-500/10 border-zinc-700 text-zinc-300'
                                : caseSummary.passed === validCount
                                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                                  : caseSummary.passed === 0
                                    ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                                    : 'bg-blue-500/10 border-blue-500/20 text-blue-300'
                            }`}
                          >
                            {validCount > 0 ? `${caseSummary.passed}/${validCount} passed` : '0 valid'}
                          </span>
                          {caseSummary.errors > 0 && (
                            <span className="inline-flex items-center px-2 py-1 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 font-mono text-xs tabular-nums">
                              {caseSummary.errors} error{caseSummary.errors === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="type-label text-zinc-500">Not run</span>
                      )}

                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleDeleteCase(tc.id)}
                            className="btn-danger px-2.5"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="btn-ghost px-2.5"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete test case ${tc.name}`}
                          onClick={() => setConfirmDeleteId(tc.id)}
                          className="btn-ghost px-2.5 text-zinc-500 hover:text-rose-300"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pl-6 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="bg-bg-panel border border-white/10 rounded-lg p-3.5 space-y-1">
                          <div className="type-label text-zinc-400">Input</div>
                          <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words">
                            {tc.inputText}
                          </pre>
                        </div>
                        <div className="bg-bg-panel border border-white/10 rounded-lg p-3.5 space-y-1">
                          <div className="type-label text-zinc-400">Expected criteria</div>
                          <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words">
                            {tc.expectedCriteria}
                          </pre>
                        </div>
                      </div>

                      {caseSummary.attempts.length > 0 && (
                        <div className="space-y-2">
                          <div className="type-label text-zinc-400">
                            Latest {caseSummary.attempts.length} attempt
                            {caseSummary.attempts.length === 1 ? '' : 's'}
                          </div>
                          <div className="divide-y divide-white/10 border border-white/10 rounded-lg bg-bg-panel">
                            {caseSummary.attempts.map((attempt, idx) => (
                              <div key={attempt.id ?? `${tc.id}-${idx}`} className="p-3.5 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <span className="font-mono text-xs text-zinc-300 tabular-nums">
                                      Run #{attempt.runNumber}
                                    </span>
                                    <AttemptStatusBadge status={attempt.status} />
                                    {attempt.execModel && (
                                      <span className="font-mono text-xs text-zinc-400">
                                        {attempt.execModel}
                                      </span>
                                    )}
                                  </div>
                                  <CostDurationSummary
                                    tokensIn={
                                      attempt.execTokensIn !== null ||
                                      attempt.judgeTokensIn !== null
                                        ? (attempt.execTokensIn ?? 0) +
                                          (attempt.judgeTokensIn ?? 0)
                                        : null
                                    }
                                    tokensOut={
                                      attempt.execTokensOut !== null ||
                                      attempt.judgeTokensOut !== null
                                        ? (attempt.execTokensOut ?? 0) +
                                          (attempt.judgeTokensOut ?? 0)
                                        : null
                                    }
                                    durationMs={
                                      attempt.execDurationMs !== null ||
                                      attempt.judgeDurationMs !== null
                                        ? (attempt.execDurationMs ?? 0) +
                                          (attempt.judgeDurationMs ?? 0)
                                        : null
                                    }
                                  />
                                </div>

                                {(attempt.judgeReason || attempt.errorMessage) && (
                                  <p
                                    className={`type-small ${
                                      attempt.status === 'error'
                                        ? 'text-amber-300'
                                        : 'text-zinc-300'
                                    }`}
                                  >
                                    {attempt.status === 'error'
                                      ? attempt.errorMessage
                                      : attempt.judgeReason}
                                  </p>
                                )}

                                {attempt.actualOutput !== null && (
                                  <pre className="font-mono text-xs text-zinc-300 bg-bg-page border border-white/10 rounded-md p-2.5 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                                    {attempt.actualOutput}
                                  </pre>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
