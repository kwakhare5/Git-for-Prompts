'use client';

import { useMemo, useRef, useState } from 'react';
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
  ProviderOverridesControl,
  VerdictBadge,
  formatPercent,
  formatSignedPoints,
} from './eval-ui';

type BisectStreamEvent =
  | {
      type: 'start';
      goodVersionNumber: number;
      badVersionNumber: number;
      runsPerCase: number;
      totalDevCases: number;
    }
  | { type: 'status'; message: string; versionNumber: number }
  | { type: 'attempt'; versionNumber: number }
  | { type: 'step'; step: BisectStep }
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
                className="bg-rose-500/20 text-rose-200 line-through px-0.5 rounded"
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
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [steps, setSteps] = useState<BisectStep[]>([]);
  const [result, setResult] = useState<BisectResult | null>(null);
  const [costs, setCosts] = useState<AttemptCostSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const invalidRange = goodVersionNumber >= badVersionNumber;

  async function handleRunBisect() {
    if (invalidRange || devCaseCount === 0 || isRunning) return;

    setError(null);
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
          if (event.type === 'status') {
            setStatusMessage(event.message);
          } else if (event.type === 'step') {
            setSteps((prev) => [...prev, event.step]);
            setStatusMessage(
              `Compared v${event.step.versionA.versionNumber} → v${event.step.versionB.versionNumber}: ${event.step.result.verdict}`
            );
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
    <div className="space-y-6 font-sans">
      {/* Bisect Launcher */}
      <section className="panel border-white/10 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Find the Bad Edit (Bisect)</h2>
            <p className="type-small text-zinc-400">
              Binary-searches between a known-good version and a bad version on {devCaseCount} dev
              test case{devCaseCount === 1 ? '' : 's'}. Stops honestly on CAN&apos;T TELL or &gt;10%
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
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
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
              className="w-full min-h-11 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/60"
            >
              {sortedAsc.map((v) => (
                <option key={v.id} value={v.versionNumber}>
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
          </label>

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

        {invalidRange && (
          <p className="type-small text-amber-300">
            Good version (v{goodVersionNumber}) must be older than bad version (v{badVersionNumber}
            ).
          </p>
        )}

        <div className="flex items-center bg-bg-panel p-1 rounded-lg border border-white/10 w-fit type-label">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(false)}
            className={`min-h-11 px-3 rounded-md font-semibold tab-interactive ${
              !fresh ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Reuse stored dev attempts
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(true)}
            className={`min-h-11 px-3 rounded-md font-semibold tab-interactive ${
              fresh ? 'bg-amber-500/20 text-amber-200' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Force fresh runs
          </button>
        </div>

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
        />

        {statusMessage && (
          <div className="border-t border-white/10 pt-4 font-mono text-xs text-sky-400">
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
        <section className="panel p-6 space-y-5 border-rose-500/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 text-xs font-semibold">
                  Regression isolated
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
        <Alert className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-200">
          <AlertTriangle className="w-5 h-5 text-amber-300" strokeWidth={1.5} />
          <AlertTitle className="type-h3 text-amber-200">
            {result.status === 'no_single_bad_edit'
              ? 'no single bad edit found'
              : result.status === 'stopped_unreliable'
                ? `Stopped at v${result.stoppedAtVersion.versionNumber} — UNRELIABLE (>10% errors)`
                : `Stopped at v${result.stoppedAtVersion.versionNumber} — CAN'T TELL`}
          </AlertTitle>
          <AlertDescription className="type-small text-amber-300/90 mt-1">
            {result.status === 'no_single_bad_edit'
              ? 'No single adjacent transition explains the drop; quality shifted gradually across edits.'
              : result.message}
          </AlertDescription>
        </Alert>
      )}

      {/* Streaming Steps Trace: Visual Step Rail + Detailed Breakdown */}
      {displayedSteps.length > 0 && (
        <section className="panel border-white/10 p-6 space-y-5">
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
                durationMs={costs.durationMs}
              />
            )}
          </div>

          <BisectStepRail
            steps={displayedSteps}
            culpritVersionNumber={culpritVersionNumber}
          />

          <div className="border border-white/10 rounded-lg overflow-hidden">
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
                      {formatSignedPoints(step.result.gapPoints)} pts (
                      {formatSignedPoints(step.result.ciLow)} to{' '}
                      {formatSignedPoints(step.result.ciHigh)})
                    </TableCell>
                    <TableCell className="p-3.5 font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                      {formatPercent(step.result.passRateA)} →{' '}
                      {formatPercent(step.result.passRateB)}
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
        </section>
      )}
    </div>
  );
}
