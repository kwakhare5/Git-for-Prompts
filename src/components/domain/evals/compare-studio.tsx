'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, GitCompare, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  type CompareReport,
  type CompareResult,
  type CompareVerdict,
  type JudgeCheck,
  type TestCase,
  type TestSplit,
  type Version,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';
import { AttemptStackBar, BootstrapForestPlot } from './eval-charts';
import {
  CostDurationSummary,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  VerdictBadge,
  formatPercent,
  formatSignedPoints,
} from './eval-ui';

type CompareStreamEvent =
  | {
      type: 'start';
      total: number;
      versionAId: string;
      versionBId: string;
      split: TestSplit;
      runsPerCase: number;
    }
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
    };

interface CompareStudioProps {
  promptId: string;
  versions: Version[];
  testCases: TestCase[];
  initialReports: CompareReport[];
  latestJudgeCheck: JudgeCheck | null;
  initialHeldOutRunCount: number;
  defaultProviders: EvalProviderConfig;
}

const VERDICT_BANNER_BORDER: Record<CompareVerdict, string> = {
  BETTER: 'border-emerald-500/35',
  WORSE: 'border-rose-500/35',
  UNRELIABLE: 'border-amber-500/35',
  CANT_TELL: 'border-white/10',
};

export function CompareStudio({
  promptId,
  versions,
  testCases,
  initialReports,
  latestJudgeCheck,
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

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    phase?: 'versionA' | 'versionB';
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const versionMap = useMemo(() => new Map(versions.map((v) => [v.id, v])), [versions]);
  const caseMap = useMemo(() => new Map(testCases.map((tc) => [tc.id, tc])), [testCases]);

  const devCases = useMemo(() => testCases.filter((tc) => tc.split === 'dev'), [testCases]);
  const heldOutCases = useMemo(
    () => testCases.filter((tc) => tc.split === 'held_out'),
    [testCases]
  );
  const activeCaseCount = split === 'held_out' ? heldOutCases.length : devCases.length;

  const hasWeakJudge =
    (latestJudgeCheck !== null && latestJudgeCheck.cohensKappa < 0.4) ||
    Boolean(activeResult?.weakJudgeWarning);

  async function handleRunCompare() {
    if (!versionAId || !versionBId || activeCaseCount === 0 || isRunning) return;

    setError(null);
    setIsRunning(true);
    setProgress({ completed: 0, total: 0 });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await consumeNdjsonStream<CompareStreamEvent>(
        '/api/evals/compare',
        {
          promptId,
          versionAId,
          versionBId,
          split,
          runsPerCase,
          fresh,
          ...overrides,
        },
        (event) => {
          if (event.type === 'start') {
            setProgress({ completed: 0, total: event.total });
          } else if (event.type === 'progress') {
            setProgress({
              completed: event.completed,
              total: event.total,
              phase: event.phase,
            });
          } else if (event.type === 'done') {
            setActiveResult(event.result);
            setReports((prev) => [event.report, ...prev]);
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
        setError('Comparison cancelled. Any completed attempts were saved.');
      } else {
        setError(err instanceof Error ? err.message : 'Comparison failed');
      }
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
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
    <div className="space-y-6 font-sans">
      <HeldOutWarningBanner count={heldOutRunCount} />

      {hasWeakJudge && (
        <Alert className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-1">
              <AlertTitle className="type-small font-semibold text-amber-200">
                Weak judge warning — Cohen&apos;s Kappa is{' '}
                {latestJudgeCheck ? latestJudgeCheck.cohensKappa.toFixed(2) : '< 0.40'}
              </AlertTitle>
              <AlertDescription className="type-small text-amber-300/90">
                Your latest judge calibration scored below 0.40 agreement with human labels. Treat
                comparison verdicts cautiously.
              </AlertDescription>
            </div>
          </div>
          <Link
            href={`/dashboard/prompts/${promptId}/judge-check`}
            className="btn-secondary shrink-0"
          >
            Review Judge Check
          </Link>
        </Alert>
      )}

      {/* Comparison Launcher */}
      <section className="panel border-white/10 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Paired Bootstrap Comparison</h2>
            <p className="type-small text-zinc-400">
              Compares Version B against baseline Version A using 2,000 paired case-level bootstrap
              resamples (95% CI).
            </p>
          </div>
          <div className="shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="btn-danger btn-interactive"
              >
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
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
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
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.id}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="type-label text-zinc-400 block">Split</span>
            <div className="grid grid-cols-2 bg-bg-panel p-1 rounded-lg border border-white/10">
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setSplit('dev')}
                className={`min-h-11 px-2.5 rounded-md type-label font-semibold tab-interactive ${
                  split === 'dev' ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Dev ({devCases.length})
              </button>
              <button
                type="button"
                disabled={isRunning}
                onClick={() => setSplit('held_out')}
                className={`min-h-11 px-2.5 rounded-md type-label font-semibold tab-interactive ${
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

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 min-h-11 cursor-pointer">
            <input
              type="checkbox"
              checked={fresh}
              disabled={isRunning}
              onChange={(e) => setFresh(e.target.checked)}
              className="w-4 h-4 rounded border-white/20 bg-bg-panel accent-blue-600"
            />
            <span className="type-small text-zinc-300">
              Force fresh runs (ignore stored attempts for these versions)
            </span>
          </label>
        </div>

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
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
                <span className="font-mono text-xs text-sky-400 font-semibold tabular-nums">
                  {progress.completed} / {progress.total} ({progressPct}%)
                </span>
              )}
            </div>
            {progress.total > 0 && (
              <Progress
                value={progressPct}
                className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-blue-600"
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

      {/* Active Result Verdict Banner + Bootstrap Forest Plot */}
      {activeResult && (
        <section className={`panel p-6 space-y-5 ${VERDICT_BANNER_BORDER[activeResult.verdict]}`}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <VerdictBadge verdict={activeResult.verdict} />
                <span className="type-h3 text-zinc-100 font-mono tabular-nums">
                  {formatSignedPoints(activeResult.gapPoints)} points
                </span>
                <span className="font-mono text-xs text-zinc-300 tabular-nums">
                  (95% CI: {formatSignedPoints(activeResult.ciLow)} to{' '}
                  {formatSignedPoints(activeResult.ciHigh)})
                </span>
              </div>
              <p className="type-small text-zinc-400">
                v{versionMap.get(activeResult.versionAId)?.versionNumber ?? '?'} vs v
                {versionMap.get(activeResult.versionBId)?.versionNumber ?? '?'} on{' '}
                {activeResult.split === 'held_out' ? 'held-out' : 'dev'} ({activeResult.pairedCases}
                /{activeResult.totalCases} paired cases, {activeResult.runsPerCase} runs/case)
              </p>
            </div>
            <CostDurationSummary
              tokensIn={activeResult.totalTokensIn}
              tokensOut={activeResult.totalTokensOut}
              durationMs={activeResult.totalDurationMs}
            />
          </div>

          <div className="bg-bg-panel border border-white/10 rounded-lg p-4 space-y-2">
            <div className="type-label text-zinc-400">
              Paired bootstrap 95% confidence interval (B − A)
            </div>
            <BootstrapForestPlot
              gapPoints={activeResult.gapPoints}
              ciLow={activeResult.ciLow}
              ciHigh={activeResult.ciHigh}
              verdict={activeResult.verdict}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-lg border border-white/10 bg-white/10 overflow-hidden">
            <div className="bg-bg-panel p-3.5">
              <div className="type-label text-zinc-400">Version A pass rate</div>
              <div className="type-number text-2xl text-zinc-100 mt-1">
                {formatPercent(activeResult.passRateA)}
              </div>
            </div>
            <div className="bg-bg-panel p-3.5">
              <div className="type-label text-zinc-400">Version B pass rate</div>
              <div className="type-number text-2xl text-zinc-100 mt-1">
                {formatPercent(activeResult.passRateB)}
              </div>
            </div>
            <div className="bg-bg-panel p-3.5">
              <div className="type-label text-zinc-400">Version A errors</div>
              <div
                className={`type-number text-2xl mt-1 ${
                  activeResult.errorCountA > 0 ? 'text-amber-300' : 'text-zinc-100'
                }`}
              >
                {activeResult.errorCountA} / {activeResult.totalAttemptsA}
              </div>
            </div>
            <div className="bg-bg-panel p-3.5">
              <div className="type-label text-zinc-400">Version B errors</div>
              <div
                className={`type-number text-2xl mt-1 ${
                  activeResult.errorCountB > 0 ? 'text-amber-300' : 'text-zinc-100'
                }`}
              >
                {activeResult.errorCountB} / {activeResult.totalAttemptsB}
              </div>
            </div>
          </div>

          {/* Per-case breakdown */}
          <div className="border border-white/10 rounded-lg overflow-hidden">
            <Table className="type-small">
              <TableHeader className="bg-bg-panel border-b border-white/10">
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Test case</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Version A</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Version B</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 text-right h-auto">
                    Delta
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-white/10">
                {activeResult.perCase.map((row) => {
                  const tc = caseMap.get(row.testCaseId);
                  const delta =
                    row.passRateA !== null && row.passRateB !== null
                      ? (row.passRateB - row.passRateA) * 100
                      : null;

                  return (
                    <TableRow key={row.testCaseId} className="border-white/10 hover:bg-bg-panel/60">
                      <TableCell className="p-3.5 text-zinc-100 font-medium">
                        {tc?.name ?? row.testCaseId}
                      </TableCell>
                      <TableCell className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          <AttemptStackBar
                            passed={row.passCountA}
                            failed={row.failCountA}
                            errors={row.errorCountA}
                            height={8}
                            className="w-16 shrink-0"
                          />
                          <span className="font-mono text-xs text-zinc-300 tabular-nums">
                            {row.passCountA}/{row.passCountA + row.failCountA} (
                            {formatPercent(row.passRateA)})
                          </span>
                          {row.errorCountA > 0 && (
                            <span className="font-mono text-xs text-amber-300 tabular-nums">
                              · {row.errorCountA} err
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="p-3.5">
                        <div className="flex items-center gap-2.5">
                          <AttemptStackBar
                            passed={row.passCountB}
                            failed={row.failCountB}
                            errors={row.errorCountB}
                            height={8}
                            className="w-16 shrink-0"
                          />
                          <span className="font-mono text-xs text-zinc-300 tabular-nums">
                            {row.passCountB}/{row.passCountB + row.failCountB} (
                            {formatPercent(row.passRateB)})
                          </span>
                          {row.errorCountB > 0 && (
                            <span className="font-mono text-xs text-amber-300 tabular-nums">
                              · {row.errorCountB} err
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell
                        className={`p-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                          delta === null
                            ? 'text-zinc-500'
                            : delta > 0
                              ? 'text-emerald-300'
                              : delta < 0
                                ? 'text-rose-300'
                                : 'text-zinc-400'
                        }`}
                      >
                        {delta === null ? '—' : `${formatSignedPoints(delta)} pts`}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {/* Saved Compare History */}
      <section className="panel border-white/10 p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="type-h3 text-zinc-100">Compare History ({reports.length})</h2>
          <p className="type-small text-zinc-400">
            Saved paired bootstrap reports for this prompt.
          </p>
        </div>

        {reports.length === 0 ? (
          <p className="type-small text-zinc-500 border-t border-white/10 pt-4">
            No comparisons saved yet. Choose two versions above and click Compare versions.
          </p>
        ) : (
          <div className="border border-white/10 rounded-lg overflow-hidden">
            <Table className="type-small">
              <TableHeader className="bg-bg-panel border-b border-white/10">
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Versions</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Split</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Verdict</TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">
                    Gap (95% CI)
                  </TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">
                    Errors (A / B)
                  </TableHead>
                  <TableHead className="p-3.5 type-label text-zinc-400 h-auto">
                    Cost &amp; time
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-white/10">
                {reports.map((report) => {
                  const vA = versionMap.get(report.versionAId);
                  const vB = versionMap.get(report.versionBId);
                  return (
                    <TableRow key={report.id} className="border-white/10 hover:bg-bg-panel/60">
                      <TableCell className="p-3.5 text-zinc-100 font-mono text-xs font-medium whitespace-nowrap tabular-nums">
                        v{vA?.versionNumber ?? '?'} → v{vB?.versionNumber ?? '?'} ({report.runsPerCase}
                        x)
                      </TableCell>
                      <TableCell className="p-3.5 text-zinc-400 whitespace-nowrap">
                        {report.split === 'held_out' ? 'held-out' : 'dev'}
                      </TableCell>
                      <TableCell className="p-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <VerdictBadge verdict={report.verdict} />
                          {report.weakJudgeWarning && (
                            <span className="type-label text-amber-300">Weak judge</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-200 whitespace-nowrap tabular-nums">
                        {formatSignedPoints(report.gapPoints)} pts ({formatSignedPoints(report.ciLow)}{' '}
                        to {formatSignedPoints(report.ciHigh)})
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-400 whitespace-nowrap tabular-nums">
                        {formatPercent(report.errorRateA)} / {formatPercent(report.errorRateB)}
                      </TableCell>
                      <TableCell className="p-3.5">
                        <CostDurationSummary
                          tokensIn={report.totalTokensIn}
                          tokensOut={report.totalTokensOut}
                          durationMs={report.totalDurationMs}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
