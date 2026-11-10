'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, GitBranch, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  type AttemptCostSummary,
  type BisectResult,
  type BisectStep,
  type FieldWordDiff,
  type Version,
  type WordDiffSegment,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';
import { BisectStepRail } from './eval-charts';
import {
  CostDurationSummary,
  EvalCallEstimate,
  type EvalRunPlan,
  ProviderOverridesControl,
  RunsPerCaseInput,
  VerdictBadge,
  formatPercent,
  formatSignedPoints,
} from './eval-ui';

type BisectStreamEvent =
  | ({
      type: 'start';
      goodVersionNumber: number;
      badVersionNumber: number;
      runsPerCase: number;
      totalDevCases: number;
    } & EvalRunPlan)
  | { type: 'status'; message: string; versionNumber: number }
  | { type: 'attempt'; versionNumber: number }
  | { type: 'step'; step: BisectStep }
  | { type: 'quota'; remainingRuns: number; quotaError: string }
  | { type: 'done'; result: BisectResult; costs?: AttemptCostSummary };

interface BisectStudioProps {
  promptId: string;
  versions: Version[];
  devCaseCount: number;
  defaultProviders: EvalProviderConfig;
}

function WordDiffBlock({
  label,
  segments,
}: {
  label: string;
  segments: WordDiffSegment[];
}) {
  return (
    <div className="bg-bg-panel border border-white/10 rounded-lg p-4 space-y-2">
      <div className="type-label text-zinc-400">{label}</div>
      <div className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-zinc-200">
        {segments.map((seg, idx) => {
          if (seg.type === 'added') {
            return (
              <ins
                key={idx}
                className="no-underline bg-emerald-500/20 text-emerald-200 px-0.5 rounded"
              >
                {seg.value}
              </ins>
            );
          }
          if (seg.type === 'removed') {
            return (
              <del
                key={idx}
                className="bg-red-500/20 text-red-200 line-through px-0.5 rounded"
              >
                {seg.value}
              </del>
            );
          }
          return <span key={idx}>{seg.value}</span>;
        })}
      </div>
    </div>
  );
}

export function BisectStudio({
  promptId,
  versions,
  devCaseCount,
  defaultProviders,
}: BisectStudioProps) {
  const sortedAsc = useMemo(
    () => [...versions].sort((a, b) => a.versionNumber - b.versionNumber),
    [versions]
  );

  const [goodVersionNumber, setGoodVersionNumber] = useState<number>(
    sortedAsc[0]?.versionNumber ?? 1
  );
  const [badVersionNumber, setBadVersionNumber] = useState<number>(
    sortedAsc[sortedAsc.length - 1]?.versionNumber ?? 1
  );
  const [runsPerCase, setRunsPerCase] = useState<number>(DEFAULT_RUNS_PER_CASE);
  const [fresh, setFresh] = useState(false);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});

  const [isRunning, setIsRunning] = useState(false);
  const [plan, setPlan] = useState<EvalRunPlan | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [steps, setSteps] = useState<BisectStep[]>([]);
  const [result, setResult] = useState<BisectResult | null>(null);
  const [costs, setCosts] = useState<AttemptCostSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const invalidRange = goodVersionNumber >= badVersionNumber;

  async function handleRunBisect() {
    if (invalidRange || devCaseCount === 0 || isRunning) return;

    setError(null);
    setPlan(null);
    setResult(null);
    setCosts(null);
    setSteps([]);
    setStatusMessage('Starting binary search on dev split...');
    setIsRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await consumeNdjsonStream<BisectStreamEvent>(
        '/api/evals/bisect',
        {
          promptId,
          goodVersionNumber,
          badVersionNumber,
          runsPerCase,
          fresh,
          ...overrides,
        },
        (event) => {
          if (event.type === 'start') {
            setPlan(event);
          } else if (event.type === 'status') {
            setStatusMessage(event.message);
          } else if (event.type === 'step') {
            setSteps((prev) => [...prev, event.step]);
            setStatusMessage(
              `Compared v${event.step.versionA.versionNumber} → v${event.step.versionB.versionNumber}: ${event.step.result.verdict}`
            );
          } else if (event.type === 'quota') {
            setError(event.quotaError + ' Remaining attempts in the selected range: up to ' + event.remainingRuns + '.');
            setStatusMessage(null);
          } else if (event.type === 'done') {
            setResult(event.result);
            setCosts(event.costs ?? null);
            setStatusMessage(null);
          }
        },
        controller.signal
      );
    } catch (err) {
      if (isAbortError(err)) {
        setError('Bisect cancelled. Any completed attempts were saved.');
      } else {
        setError(err instanceof Error ? err.message : 'Bisect failed');
      }
      setStatusMessage(null);
    } finally {
      abortRef.current = null;
      setIsRunning(false);
    }
  }

  if (versions.length < 2) {
    return (
      <div className="panel border-white/10 p-8 text-center space-y-3">
        <h2 className="type-h3 text-zinc-100">Need at least 2 versions to bisect</h2>
        <p className="type-small text-zinc-400">
          Bisect binary-searches prompt version history to isolate the edit that introduced a
          regression.
        </p>
        <Link href={`/dashboard/prompts/${promptId}/edit`} className="btn-primary">
          Create new version
        </Link>
      </div>
    );
  }

  if (devCaseCount === 0) {
    return (
      <div className="panel border-white/10 p-8 text-center space-y-3">
        <h2 className="type-h3 text-zinc-100">No dev test cases found</h2>
        <p className="type-small text-zinc-400">
          Bisect runs exclusively on the dev split so held-out data stays untouched. Add test cases
          in Tests first.
        </p>
        <Link href={`/dashboard/prompts/${promptId}/tests`} className="btn-primary">
          Go to Tests
        </Link>
      </div>
    );
  }

  const displayedSteps = result ? result.steps : steps;
  const culpritVersionNumber =
    result && result.status === 'found' ? result.culpritVersion.versionNumber : null;

  return (
    <div className="space-y-5 font-sans">
      {/* Bisect Launcher */}
      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Find the Bad Edit (Bisect)</h2>
            <p className="type-small text-zinc-400">
              Searches between a known-good version and a broken version on {devCaseCount} dev
              test case{devCaseCount === 1 ? '' : 's'}. Stops if a step is a tie or has &gt;10%
              errors.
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
                <span>Stop bisect</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={invalidRange}
                onClick={handleRunBisect}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <GitBranch className="w-4 h-4" strokeWidth={1.5} />
                <span>Find bad edit</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/10 pt-4">
          <label className="space-y-1.5 block">
            <span className="type-label text-zinc-400 block">Known-good version (G)</span>
            <select
              aria-label="Good version"
              value={goodVersionNumber}
              disabled={isRunning}
              onChange={(e) => setGoodVersionNumber(Number.parseInt(e.target.value, 10))}
              className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 block">
            <span className="type-label text-zinc-400 block">Known-bad version (B)</span>
            <select
              aria-label="Bad version"
              value={badVersionNumber}
              disabled={isRunning}
              onChange={(e) => setBadVersionNumber(Number.parseInt(e.target.value, 10))}
              className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

          <RunsPerCaseInput
            value={runsPerCase}
            disabled={isRunning}
            onChange={setRunsPerCase}
          />
        </div>

        {invalidRange && (
          <p className="type-small text-yellow-300">
            Good version (v{goodVersionNumber}) must be older than bad version (v{badVersionNumber}
            ).
          </p>
        )}

        <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10 w-fit type-label">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(false)}
            className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
              !fresh ? 'bg-primary text-primary-foreground' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Reuse saved dev runs
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(true)}
            className={`min-h-11 md:min-h-7 px-3 rounded-md font-semibold tab-interactive ${
              fresh ? 'bg-yellow-500/20 text-yellow-200' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Re-run from scratch
          </button>
        </div>

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
        />

        <EvalCallEstimate
          upperBound={invalidRange ? 0 : sortedAsc.filter((version) =>
            version.versionNumber >= goodVersionNumber && version.versionNumber <= badVersionNumber
          ).length * devCaseCount * runsPerCase}
          plan={isRunning ? plan : null}
        />

        {statusMessage && (
          <div className="border-t border-white/10 pt-4 font-mono text-xs text-blue-300">
            {statusMessage}
          </div>
        )}

        {error && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{error}</AlertDescription>
          </Alert>
        )}
      </section>

      {/* Bisect Outcome: Found Culprit */}
      {result && result.status === 'found' && (
        <section className="panel p-4 md:p-5 space-y-4 border-red-500/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-red-500/10 border-red-500/25 text-red-300 text-xs font-semibold">
                  Bad edit found
                </span>
                <h2 className="type-h3 text-zinc-100 font-mono">
                  v{result.culpritVersion.versionNumber} broke quality (vs v
                  {result.prevVersion.versionNumber})
                </h2>
              </div>
              {result.culpritVersion.commitMessage && (
                <p className="type-small text-zinc-400">
                  Commit message: &ldquo;{result.culpritVersion.commitMessage}&rdquo;
                </p>
              )}
            </div>

            <Link
              href={`/dashboard/prompts/${promptId}/diff?from=${result.prevVersion.id}&to=${result.culpritVersion.id}`}
              className="btn-secondary shrink-0"
            >
              Open in Monaco Diff
            </Link>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-4">
            {result.fieldWordDiffs.length > 0 ? (
              result.fieldWordDiffs.map((fieldDiff: FieldWordDiff) => (
                <WordDiffBlock
                  key={fieldDiff.field}
                  label={`Changed field: ${fieldDiff.field}`}
                  segments={fieldDiff.segments}
                />
              ))
            ) : (
              <WordDiffBlock label="Prompt content diff" segments={result.wordDiff} />
            )}
          </div>
        </section>
      )}

      {/* Bisect Outcome: Honest Stop Alert */}
      {result && result.status !== 'found' && (
        <Alert className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 md:p-5 text-yellow-200">
          <AlertTriangle className="w-5 h-5 text-yellow-300" strokeWidth={1.5} />
          <AlertTitle className="type-h3 text-yellow-200">
            {result.status === 'no_single_bad_edit'
              ? 'No single bad edit found'
              : result.status === 'stopped_unreliable'
                ? `Stopped at v${result.stoppedAtVersion.versionNumber} — UNRELIABLE (>10% errors)`
                : `Stopped at v${result.stoppedAtVersion.versionNumber} — CAN'T TELL`}
          </AlertTitle>
          <AlertDescription className="type-small text-yellow-300/90 mt-1">
            {result.status === 'no_single_bad_edit'
              ? 'The tested adjacent edits did not individually explain the measured drop.'
              : result.message}
          </AlertDescription>
        </Alert>
      )}

      {/* Streaming Steps Trace: Visual Step Rail + Detailed Breakdown */}
      {displayedSteps.length > 0 && (
        <section className="panel border-white/10 p-4 md:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="type-h3 text-zinc-100">
                Bisect Comparison Steps ({displayedSteps.length})
              </h2>
              <p className="type-small text-zinc-400">
                Paired bootstrap checks executed during this binary search.
              </p>
            </div>
            {costs && (
              <CostDurationSummary
                tokensIn={costs.tokensIn}
                tokensOut={costs.tokensOut}
                tokensInPartial={costs.tokensInPartial}
                tokensOutPartial={costs.tokensOutPartial}
                durationMs={costs.durationMs}
              />
            )}
          </div>

          {!isRunning && plan && <EvalCallEstimate upperBound={0} plan={plan} />}

          <BisectStepRail
            steps={displayedSteps}
            culpritVersionNumber={culpritVersionNumber}
          />

          <details className="border border-white/10 rounded-lg bg-bg-panel/40">
            <summary className="cursor-pointer px-4 py-2.5 min-h-11 md:min-h-9 flex items-center type-label text-zinc-300 hover:text-zinc-100">
              Detailed step metrics table
            </summary>
            <div className="border-t border-white/10 overflow-x-auto">
              <Table className="type-small">
                <TableHeader className="bg-bg-panel border-b border-white/10">
                  <TableRow className="border-white/10 hover:bg-transparent">
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Step</TableHead>
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Comparison</TableHead>
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Verdict</TableHead>
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">
                      Gap (95% CI)
                    </TableHead>
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">
                      Pass rates (A → B)
                    </TableHead>
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Errors</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-white/10">
                  {displayedSteps.map((step, idx) => (
                    <TableRow
                      key={`${step.versionA.id}-${step.versionB.id}-${idx}`}
                      className="border-white/10 hover:bg-bg-panel/60"
                    >
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-400 tabular-nums">
                        #{idx + 1}
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-100 font-medium whitespace-nowrap tabular-nums">
                        v{step.versionA.versionNumber} → v{step.versionB.versionNumber}
                      </TableCell>
                      <TableCell className="p-3.5 whitespace-nowrap">
                        <VerdictBadge verdict={step.result.verdict} />
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-200 whitespace-nowrap tabular-nums">
                        {step.result.pairedCases >= 2 ? (
                          <>{formatSignedPoints(step.result.gapPoints)} pts (
                          {formatSignedPoints(step.result.ciLow)} to{' '}
                          {formatSignedPoints(step.result.ciHigh)})</>
                        ) : 'Unavailable'}
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                        {step.result.pairedCases > 0 ? (
                          <>{formatPercent(step.result.passRateA)} →{' '}
                          {formatPercent(step.result.passRateB)}</>
                        ) : 'Unavailable'}
                        <div>{step.result.pairedCases}/{step.result.totalCases} paired cases</div>
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-400 whitespace-nowrap tabular-nums">
                        {step.result.errorCountA}/{step.result.totalAttemptsA} ·{' '}
                        {step.result.errorCountB}/{step.result.totalAttemptsB}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
