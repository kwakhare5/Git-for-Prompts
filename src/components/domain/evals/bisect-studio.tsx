'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { GitBranch, Square } from 'lucide-react';
import {
  DEFAULT_RUNS_PER_CASE,
  type AttemptCostSummary,
  type BisectResult,
  type BisectStep,
  type Version,
} from '@gfp/core';
import { formatVersionLabel } from '@/lib/format-version-label';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  EvalCallEstimate,
  FreshRunToggle,
  ProviderOverridesControl,
  RunsPerCaseInput,
  type EvalRunPlan,
} from './eval-ui';
import { BisectResults } from './bisect-results';
import { useEvalStream } from './use-eval-stream';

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

  const [plan, setPlan] = useState<EvalRunPlan | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [steps, setSteps] = useState<BisectStep[]>([]);
  const [result, setResult] = useState<BisectResult | null>(null);
  const [costs, setCosts] = useState<AttemptCostSummary | null>(null);

  const { isRunning, error, setError, startStream, stopStream } = useEvalStream();

  const invalidRange = goodVersionNumber >= badVersionNumber;

  async function handleRunBisect() {
    if (invalidRange || devCaseCount === 0) return;

    await startStream<BisectStreamEvent>({
      url: '/api/evals/bisect',
      body: {
        promptId,
        goodVersionNumber,
        badVersionNumber,
        runsPerCase,
        fresh,
        ...overrides,
      },
      cancelMessage: 'Bisect cancelled. Any completed attempts were saved.',
      defaultErrorMessage: 'Bisect failed',
      onBeforeStart: () => {
        setPlan(null);
        setResult(null);
        setCosts(null);
        setSteps([]);
        setStatusMessage('Starting binary search on dev split...');
      },
      onEvent: (event) => {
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
          setError(
            `${event.quotaError} Remaining attempts in the selected range: up to ${event.remainingRuns}.`
          );
          setStatusMessage(null);
        } else if (event.type === 'done') {
          setResult(event.result);
          setCosts(event.costs ?? null);
          setStatusMessage(null);
        }
      },
      onError: () => setStatusMessage(null),
    });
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

  return (
    <div className="space-y-5 font-sans">
      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Find the Bad Edit (Bisect)</h2>
            <p className="type-small text-zinc-400">
              Searches between a known-good version and a broken version on {devCaseCount} dev test
              case{devCaseCount === 1 ? '' : 's'}. Stops if a step is a tie or has &gt;10% errors.
            </p>
          </div>
          <div className="shrink-0">
            {isRunning ? (
              <button type="button" onClick={stopStream} className="btn-danger btn-interactive">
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

          <RunsPerCaseInput value={runsPerCase} disabled={isRunning} onChange={setRunsPerCase} />
        </div>

        {invalidRange && (
          <p className="type-small text-yellow-300">
            Good version (v{goodVersionNumber}) must be older than bad version (v{badVersionNumber}).
          </p>
        )}

        <FreshRunToggle
          value={fresh}
          disabled={isRunning}
          onChange={setFresh}
          reuseLabel="Reuse saved dev runs"
        />

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          disabled={isRunning}
        />

        <EvalCallEstimate
          upperBound={
            invalidRange
              ? 0
              : sortedAsc.filter(
                  (version) =>
                    version.versionNumber >= goodVersionNumber &&
                    version.versionNumber <= badVersionNumber
                ).length *
                devCaseCount *
                runsPerCase
          }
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

      <BisectResults
        promptId={promptId}
        result={result}
        steps={steps}
        costs={costs}
        plan={plan}
        isRunning={isRunning}
      />
    </div>
  );
}
