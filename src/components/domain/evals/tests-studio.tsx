'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Play, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  selectLatestAttempts,
  summarizeAttempts,
  type Attempt,
  type EvaluationSummary,
  type TestCase,
  type TestSplit,
  type Version,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { AttemptStackBar } from './eval-charts';
import {
  EvalCallEstimate,
  FreshRunToggle,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  RunsPerCaseInput,
  SplitToggle,
  formatDurationMs,
  formatPercent,
  formatTokensCount,
  type EvalRunPlan,
} from './eval-ui';
import { TestCasesManager } from './test-cases-manager';
import { useEvalStream } from './use-eval-stream';

type RunStreamEvent =
  | ({ type: 'start'; total: number; versionId: string; split: TestSplit; runsPerCase: number } & EvalRunPlan)
  | { type: 'attempt'; completed: number; total: number; attempt: Attempt }
  | {
      type: 'done';
      summary: EvaluationSummary<Attempt>;
      heldOutWarning: boolean;
      heldOutRunCount: number;
      remainingRuns: number;
      quotaError?: string;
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
  const [fresh, setFresh] = useState(false);
  const [plan, setPlan] = useState<EvalRunPlan | null>(null);
  const [split, setSplit] = useState<TestSplit>('dev');
  const [runsPerCase, setRunsPerCase] = useState<number>(DEFAULT_RUNS_PER_CASE);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});

  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [liveAttempts, setLiveAttempts] = useState<Attempt[] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { isRunning, error: runError, setError: setRunError, startStream, stopStream } = useEvalStream();

  const devCases = useMemo(() => testCases.filter((tc) => tc.split === 'dev'), [testCases]);
  const heldOutCases = useMemo(() => testCases.filter((tc) => tc.split === 'held_out'), [testCases]);
  const activeCases = split === 'held_out' ? heldOutCases : devCases;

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

  async function handleRunEval() {
    if (!selectedVersionId || activeCases.length === 0) return;

    await startStream<RunStreamEvent>({
      url: '/api/evals/run',
      body: {
        promptId,
        versionId: selectedVersionId,
        split,
        runsPerCase,
        fresh,
        ...overrides,
      },
      cancelMessage: 'Evaluation run cancelled. Completed attempts were saved.',
      defaultErrorMessage: 'Evaluation run failed',
      onBeforeStart: () => {
        setPlan(null);
        setActionError(null);
        setActionSuccess(null);
        setLiveAttempts([]);
        setProgress({ completed: 0, total: activeCases.length * runsPerCase });
      },
      onEvent: (event) => {
        if (event.type === 'start') {
          setPlan(event);
          setProgress({ completed: 0, total: event.total });
        } else if (event.type === 'attempt') {
          setProgress({ completed: event.completed, total: event.total });
          setLiveAttempts((prev) => [...(prev ?? []), event.attempt]);
          setAttemptsByVersion((prev) => ({
            ...prev,
            [selectedVersionId]: [...(prev[selectedVersionId] ?? []), event.attempt],
          }));
        } else if (event.type === 'done') {
          setLiveAttempts(event.summary.attempts);
          if (event.quotaError) {
            setRunError(`${event.quotaError} Remaining attempts: ${event.remainingRuns}.`);
          }
          if (event.heldOutRunCount > 0) {
            setHeldOutRunCount(event.heldOutRunCount);
          }
          router.refresh();
        }
      },
      onError: () => setLiveAttempts(null),
    });
  }

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-5 font-sans">
      <HeldOutWarningBanner count={heldOutRunCount} />

      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Repeat-Run Evaluation</h2>
            <p className="type-small text-zinc-400">
              Run each test N times to see if answers stay consistent. Broken judge calls are
              counted as errors, never fake failures.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isRunning ? (
              <button type="button" onClick={stopStream} className="btn-danger btn-interactive">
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
                  {activeCases.length * runsPerCase} attempts)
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
                  setPlan(null);
                }}
                className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatVersionLabel(v)}
                  </option>
                ))}
              </select>
            </label>

            <SplitToggle
              label="Dataset split"
              value={split}
              devCount={devCases.length}
              heldOutCount={heldOutCases.length}
              disabled={isRunning}
              onChange={(next) => {
                setSplit(next);
                setLiveAttempts(null);
                setPlan(null);
              }}
            />

            <RunsPerCaseInput
              value={runsPerCase}
              disabled={isRunning}
              onChange={(next) => {
                setRunsPerCase(next);
                setLiveAttempts(null);
                setPlan(null);
              }}
            />
          </div>
        )}

        {split === 'held_out' && heldOutRunCount >= 1 && (
          <Alert className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3.5 text-yellow-200">
            <AlertTriangle className="w-4 h-4 text-yellow-300" strokeWidth={1.5} />
            <AlertDescription className="type-small text-yellow-200">
              Caution: this prompt already has {heldOutRunCount} final (held-out) run
              {heldOutRunCount === 1 ? '' : 's'}. Running it again can overfit to your final check.
            </AlertDescription>
          </Alert>
        )}

        <FreshRunToggle
          value={fresh}
          disabled={isRunning}
          onChange={(next) => {
            setFresh(next);
            setPlan(null);
          }}
        />

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={(next) => {
            setOverrides(next);
            setPlan(null);
          }}
          disabled={isRunning}
        />
        <EvalCallEstimate
          upperBound={activeCases.length * runsPerCase}
          plan={isRunning || liveAttempts !== null ? plan : null}
        />

        {progress && isRunning && (
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between type-small">
              <span className="text-zinc-300">Running evaluation attempts...</span>
              <span className="type-number text-xs text-blue-300 font-semibold">
                {progress.completed} / {progress.total} ({progressPct}%)
              </span>
            </div>
            <Progress
              value={progressPct}
              className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-primary"
            />
          </div>
        )}

        {runError && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{runError}</AlertDescription>
          </Alert>
        )}

        {displayedSummary.totalAttempts > 0 && (
          <div className="border-t border-white/10 pt-4 space-y-4">
            {displayedSummary.unreliable && (
              <Alert className="rounded-lg border border-orange-500/30 bg-orange-500/10 p-4 text-orange-200">
                <AlertTriangle className="w-5 h-5 text-orange-300" strokeWidth={1.5} />
                <AlertTitle className="type-small font-semibold text-orange-200">
                  UNRELIABLE — more than 10% of runs errored
                </AlertTitle>
                <AlertDescription className="type-small text-orange-300/90 mt-1">
                  {displayedSummary.errorCount} of {displayedSummary.totalAttempts} runs errored (
                  {formatPercent(displayedSummary.errorRate)}). Fix model or judge errors before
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
                  <span className="w-2 h-2 rounded-full bg-orange-500" />
                  Error {displayedSummary.errorCount}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-lg border border-white/10 bg-white/10 overflow-hidden">
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Pass rate (valid runs)</div>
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
                <div className="type-label text-zinc-400">Errors</div>
                <div
                  className={`type-number text-2xl mt-1 ${
                    displayedSummary.errorCount > 0 ? 'text-orange-300' : 'text-zinc-100'
                  }`}
                >
                  {displayedSummary.errorCount} of {displayedSummary.totalAttempts}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Tokens &amp; time</div>
                <div className="type-number text-xs text-zinc-200 mt-2">
                  {formatTokensCount(displayedSummary.totalTokensIn, displayedSummary.tokensInPartial)} in /{' '}
                  {formatTokensCount(displayedSummary.totalTokensOut, displayedSummary.tokensOutPartial)} out
                </div>
                <div className="type-number text-xs text-zinc-400 mt-0.5">
                  {formatDurationMs(displayedSummary.totalDurationMs)}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      <TestCasesManager
        promptId={promptId}
        testCases={testCases}
        activeCases={activeCases}
        devCount={devCases.length}
        heldOutCount={heldOutCases.length}
        split={split}
        caseSummaries={displayedSummary.cases}
        onTestCasesChange={setTestCases}
        actionError={actionError}
        actionSuccess={actionSuccess}
        onActionError={setActionError}
        onActionSuccess={setActionSuccess}
      />
    </div>
  );
}
