'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, GitBranch, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  type BisectResult,
  type BisectStep,
  type FieldWordDiff,
  type Version,
  type WordDiffSegment,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';
import {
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
  | { type: 'done'; result: BisectResult };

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
    <div className="bg-bg-panel border border-zinc-800/80 rounded-lg p-4 space-y-2">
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
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const invalidRange = goodVersionNumber >= badVersionNumber;

  async function handleRunBisect() {
    if (invalidRange || devCaseCount === 0 || isRunning) return;

    setError(null);
    setResult(null);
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
      <div className="panel p-8 text-center space-y-3">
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
      <div className="panel p-8 text-center space-y-3">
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

  return (
    <div className="space-y-6 font-sans">
      {/* Bisect Launcher */}
      <section className="panel p-6 space-y-5">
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-zinc-800/80 pt-4">
          <label className="space-y-1.5 block">
            <span className="type-label text-zinc-400 block">Known-good version (G)</span>
            <select
              aria-label="Good version"
              value={goodVersionNumber}
              disabled={isRunning}
              onChange={(e) => setGoodVersionNumber(Number.parseInt(e.target.value, 10))}
              className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/50"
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
              className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small text-zinc-100 focus:outline-none focus:border-blue-500/50"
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
              className="w-full min-h-11 bg-bg-panel border border-zinc-800 rounded-lg px-3 type-small type-number text-zinc-100 focus:outline-none focus:border-blue-500/50"
            />
          </label>
        </div>

        {invalidRange && (
          <p className="type-small text-amber-300">
            Good version (v{goodVersionNumber}) must be older than bad version (v{badVersionNumber}
            ).
          </p>
        )}

        <div className="flex items-center bg-bg-page p-1 rounded-lg border border-zinc-800 w-fit type-label">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(false)}
            className={`min-h-9 px-3 rounded-md font-semibold tab-interactive ${
              !fresh ? 'bg-blue-500/15 text-blue-200' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Reuse stored dev attempts
          </button>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => setFresh(true)}
            className={`min-h-9 px-3 rounded-md font-semibold tab-interactive ${
              fresh ? 'bg-amber-500/15 text-amber-200' : 'text-zinc-400 hover:text-zinc-100'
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
          <div className="border-t border-zinc-800/80 pt-4 type-small text-blue-300">
            {statusMessage}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 type-small text-rose-200"
          >
            {error}
          </div>
        )}
      </section>

      {/* Bisect Outcome */}
      {result && result.status === 'found' && (
        <section className="panel p-6 space-y-5 border-rose-500/30">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 type-label font-semibold">
                  Regression isolated
                </span>
                <h2 className="type-h3 text-zinc-100">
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

          <div className="space-y-3 border-t border-zinc-800/80 pt-4">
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

      {result && result.status !== 'found' && (
        <section
          role="alert"
          className="panel p-5 border-amber-500/30 bg-amber-500/10 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" strokeWidth={1.5} />
          <div className="space-y-1">
            <h2 className="type-h3 text-amber-200">
              {result.status === 'no_single_bad_edit'
                ? 'no single bad edit found'
                : result.status === 'stopped_unreliable'
                  ? `Stopped at v${result.stoppedAtVersion.versionNumber} — UNRELIABLE (>10% errors)`
                  : `Stopped at v${result.stoppedAtVersion.versionNumber} — CAN'T TELL`}
            </h2>
            <p className="type-small text-amber-300/90">
              {result.status === 'no_single_bad_edit'
                ? 'No single adjacent transition explains the drop; quality shifted gradually across edits.'
                : result.message}
            </p>
          </div>
        </section>
      )}

      {/* Streaming Steps Trace */}
      {displayedSteps.length > 0 && (
        <section className="panel p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">
              Bisect Comparison Steps ({displayedSteps.length})
            </h2>
            <p className="type-small text-zinc-400">
              Paired bootstrap checks executed during this search.
            </p>
          </div>

          <div className="overflow-x-auto border border-zinc-800/90 rounded-lg">
            <table className="w-full text-left type-small">
              <thead className="bg-bg-panel border-b border-zinc-800/90">
                <tr>
                  <th className="p-3.5 type-label text-zinc-400">Step</th>
                  <th className="p-3.5 type-label text-zinc-400">Comparison</th>
                  <th className="p-3.5 type-label text-zinc-400">Verdict</th>
                  <th className="p-3.5 type-label text-zinc-400">Gap (95% CI)</th>
                  <th className="p-3.5 type-label text-zinc-400">Pass rates (A → B)</th>
                  <th className="p-3.5 type-label text-zinc-400">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {displayedSteps.map((step, idx) => (
                  <tr key={`${step.versionA.id}-${step.versionB.id}-${idx}`}>
                    <td className="p-3.5 type-number text-zinc-400">#{idx + 1}</td>
                    <td className="p-3.5 text-zinc-100 font-medium whitespace-nowrap">
                      v{step.versionA.versionNumber} → v{step.versionB.versionNumber}
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <VerdictBadge verdict={step.result.verdict} />
                    </td>
                    <td className="p-3.5 type-number text-zinc-200 whitespace-nowrap">
                      {formatSignedPoints(step.result.gapPoints)} pts (
                      {formatSignedPoints(step.result.ciLow)} to{' '}
                      {formatSignedPoints(step.result.ciHigh)})
                    </td>
                    <td className="p-3.5 type-number text-zinc-300 whitespace-nowrap">
                      {formatPercent(step.result.passRateA)} →{' '}
                      {formatPercent(step.result.passRateB)}
                    </td>
                    <td className="p-3.5 type-number text-zinc-400 whitespace-nowrap">
                      {step.result.errorCountA}/{step.result.totalAttemptsA} ·{' '}
                      {step.result.errorCountB}/{step.result.totalAttemptsB}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
