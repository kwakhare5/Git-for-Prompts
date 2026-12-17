'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, GitCompare, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  type CompareReport,
  type CompareResult,
  type TestCase,
  type TestSplit,
  type Version,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  EvalCallEstimate,
  FreshRunToggle,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  RunsPerCaseInput,
  SplitToggle,
  type EvalRunPlan,
} from './eval-ui';
import { CompareHistorySection, CompareResultPanel } from './compare-result-panel';
import { useEvalStream } from './use-eval-stream';

type CompareStreamEvent =
  | ({
      type: 'start';
      total: number;
      versionAId: string;
      versionBId: string;
      split: TestSplit;
      runsPerCase: number;
    } & EvalRunPlan)
  | {
      type: 'progress';
      phase: 'versionA' | 'versionB';
      completed: number;
      total: number;
    }
  | {
      type: 'done';
      report: CompareReport;
      result: CompareResult;
      heldOutWarning: boolean;
      heldOutRunCount: number;
      remainingRuns: number;
      quotaError?: string;
    };

interface CompareStudioProps {
  promptId: string;
  versions: Version[];
  testCases: TestCase[];
  initialReports: CompareReport[];
  initialHeldOutRunCount: number;
  defaultProviders: EvalProviderConfig;
}

export function CompareStudio({
  promptId,
  versions,
  testCases,
  initialReports,
  initialHeldOutRunCount,
  defaultProviders,
}: CompareStudioProps) {
  const router = useRouter();
  const sortedAsc = useMemo(
    () => [...versions].sort((a, b) => a.versionNumber - b.versionNumber),
    [versions]
  );

  const defaultA =
    sortedAsc.length >= 2 ? sortedAsc[sortedAsc.length - 2].id : (sortedAsc[0]?.id ?? '');
  const defaultB = sortedAsc.length >= 1 ? sortedAsc[sortedAsc.length - 1].id : '';

  const [versionAId, setVersionAId] = useState(defaultA);
  const [versionBId, setVersionBId] = useState(defaultB);
  const [split, setSplit] = useState<TestSplit>('dev');
  const [runsPerCase, setRunsPerCase] = useState<number>(DEFAULT_RUNS_PER_CASE);
  const [fresh, setFresh] = useState(false);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});

  const [reports, setReports] = useState<CompareReport[]>(initialReports);
  const [activeResult, setActiveResult] = useState<CompareResult | null>(null);
  const [heldOutRunCount, setHeldOutRunCount] = useState(initialHeldOutRunCount);

  const [plan, setPlan] = useState<EvalRunPlan | null>(null);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    phase?: 'versionA' | 'versionB';
  } | null>(null);

  const { isRunning, error, setError, startStream, stopStream } = useEvalStream();

  const versionMap = useMemo(() => new Map(versions.map((v) => [v.id, v])), [versions]);
  const caseMap = useMemo(() => new Map(testCases.map((tc) => [tc.id, tc])), [testCases]);

  const devCases = useMemo(() => testCases.filter((tc) => tc.split === 'dev'), [testCases]);
  const heldOutCases = useMemo(() => testCases.filter((tc) => tc.split === 'held_out'), [testCases]);
  const activeCaseCount = split === 'held_out' ? heldOutCases.length : devCases.length;

  async function handleRunCompare() {
    if (!versionAId || !versionBId || activeCaseCount === 0) return;

    await startStream<CompareStreamEvent>({
      url: '/api/evals/compare',
      body: {
        promptId,
        versionAId,
        versionBId,
        split,
        runsPerCase,
        fresh,
        ...overrides,
      },
      cancelMessage: 'Comparison cancelled. Any completed attempts were saved.',
      defaultErrorMessage: 'Comparison failed',
      onBeforeStart: () => {
        setPlan(null);
        setActiveResult(null);
        setProgress({ completed: 0, total: 0 });
      },
      onEvent: (event) => {
        if (event.type === 'start') {
          setPlan(event);
          setProgress({ completed: 0, total: event.total });
        } else if (event.type === 'progress') {
          setProgress({
            completed: event.completed,
            total: event.total,
            phase: event.phase,
          });
        } else if (event.type === 'done') {
          setActiveResult(event.result);
          if (event.quotaError) {
            setError(`${event.quotaError} Remaining attempts: ${event.remainingRuns}.`);
          }
          setReports((prev) => [event.report, ...prev]);
          if (event.heldOutRunCount > 0) {
            setHeldOutRunCount(event.heldOutRunCount);
          }
          router.refresh();
        }
      },
    });
  }

  if (versions.length < 2) {
    return (
      <div className="panel border-white/10 p-8 text-center space-y-3">
        <h2 className="type-h3 text-zinc-100">Need at least 2 versions to compare</h2>
        <p className="type-small text-zinc-400">
          Save another snapshot in the editor to compare versions with paired bootstrap confidence
          intervals.
        </p>
        <Link href={`/dashboard/prompts/${promptId}/edit`} className="btn-primary">
          Create new version
        </Link>
      </div>
    );
  }

  if (testCases.length === 0) {
    return (
      <div className="panel border-white/10 p-8 text-center space-y-3">
        <h2 className="type-h3 text-zinc-100">No test cases yet</h2>
        <p className="type-small text-zinc-400">
          Add or import test cases in the Tests tab before comparing two prompt versions.
        </p>
        <Link href={`/dashboard/prompts/${promptId}/tests`} className="btn-primary">
          Go to Tests
        </Link>
      </div>
    );
  }

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  return (
    <div className="space-y-5 font-sans">
      <HeldOutWarningBanner count={heldOutRunCount} />

      {activeResult?.weakJudgeWarning && (
        <Alert className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-4 text-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-300 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-1">
              <AlertTitle className="type-small font-semibold text-orange-200">
                Weak judge warning. Agreement for the selected judge is below 0.40.
              </AlertTitle>
              <AlertDescription className="type-small text-orange-300/90">
                Review the calibration sample before relying on this comparison.
              </AlertDescription>
            </div>
          </div>
          <Link href={`/dashboard/prompts/${promptId}/judge-check`} className="btn-secondary shrink-0">
            Review Judge Check
          </Link>
        </Alert>
      )}

      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Compare Two Versions</h2>
            <p className="type-small text-zinc-400">
              Checks whether Version B truly beat Version A across 2,000 resampled tests (95% range),
              or if the difference could be luck.
            </p>
          </div>
          <div className="shrink-0">
            {isRunning ? (
              <button type="button" onClick={stopStream} className="btn-danger btn-interactive">
                <Square className="w-4 h-4" strokeWidth={1.5} />
                <span>Stop comparison</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRunCompare}
                disabled={activeCaseCount === 0}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <GitCompare className="w-4 h-4" strokeWidth={1.5} />
                <span>Compare versions</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-white/10 pt-4">
          <label className="space-y-1.5 block">
            <span className="type-label text-zinc-400 block">Baseline (Version A)</span>
            <select
              aria-label="Version A"
              value={versionAId}
              disabled={isRunning}
              onChange={(e) => setVersionAId(e.target.value)}
              className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="type-label text-zinc-400 block">Candidate (Version B)</span>
            <select
              aria-label="Version B"
              value={versionBId}
              disabled={isRunning}
              onChange={(e) => setVersionBId(e.target.value)}
              className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

          <SplitToggle
            label="Split"
            value={split}
            devCount={devCases.length}
            heldOutCount={heldOutCases.length}
            disabled={isRunning}
            onChange={setSplit}
          />

          <RunsPerCaseInput value={runsPerCase} disabled={isRunning} onChange={setRunsPerCase} />
        </div>

        <FreshRunToggle value={fresh} disabled={isRunning} onChange={setFresh} />

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
        />
        <EvalCallEstimate
          upperBound={activeCaseCount * runsPerCase * (versionAId === versionBId ? 1 : 2)}
          plan={isRunning ? plan : null}
        />

        {progress && isRunning && (
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between type-small">
              <span className="text-zinc-300">
                {progress.total === 0
                  ? 'Computing paired bootstrap from stored attempts...'
                  : `Running missing attempts (${progress.phase === 'versionB' ? 'Version B' : 'Version A'})...`}
              </span>
              {progress.total > 0 && (
                <span className="font-mono text-xs text-blue-300 font-semibold tabular-nums">
                  {progress.completed} / {progress.total} ({progressPct}%)
                </span>
              )}
            </div>
            {progress.total > 0 && (
              <Progress
                value={progressPct}
                className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-primary"
              />
            )}
          </div>
        )}

        {error && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{error}</AlertDescription>
          </Alert>
        )}
      </section>

      {activeResult && (
        <CompareResultPanel
          activeResult={activeResult}
          plan={plan}
          versionMap={versionMap}
          caseMap={caseMap}
        />
      )}

      <CompareHistorySection reports={reports} versionMap={versionMap} />
    </div>
  );
}
