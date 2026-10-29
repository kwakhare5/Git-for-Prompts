'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ShieldCheck,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import {
  getKappaBand,
  type Attempt,
  type HeldOutRun,
  type HumanLabel,
  type HumanLabelValue,
  type JudgeAgreementResult,
  type FlipRateResult,
  type JudgeCheck,
  type KappaBand,
} from '@gfp/core';
import { saveHumanLabel } from '@/lib/actions/labels';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { consumeNdjsonStream, isAbortError } from './stream-ndjson';
import {
  CostDurationSummary,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  formatPercent,
} from './eval-ui';

export interface LabelableAttemptItem {
  attempt: Attempt;
  versionNumber: number;
  testCaseName: string;
  inputText: string;
  expectedCriteria: string;
}

type JudgeCheckStreamEvent =
  | { type: 'start'; total: number; judgeModel: string }
  | { type: 'progress'; completed: number; total: number; attemptId: string }
  | {
      type: 'done';
      judgeCheck: JudgeCheck;
      details: {
        agreement: JudgeAgreementResult;
        orderSwap: FlipRateResult;
        repeat: FlipRateResult;
      };
    };

interface JudgeCheckStudioProps {
  promptId: string;
  labelableAttempts: LabelableAttemptItem[];
  initialHumanLabels: (HumanLabel & { attempt: Attempt })[];
  initialJudgeChecks: JudgeCheck[];
  heldOutRuns: HeldOutRun[];
  versionNumberById: Record<string, number>;
  defaultProviders: EvalProviderConfig;
}

function KappaBandBadge({ kappa }: { kappa: number }) {
  const band: KappaBand = getKappaBand(kappa);
  switch (band) {
    case 'very_good':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 type-label font-semibold">
          Very good (&gt; 0.8)
        </span>
      );
    case 'good':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 type-label font-semibold">
          Good (0.6–0.8)
        </span>
      );
    case 'fair':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 type-label font-semibold">
          Fair (0.4–0.6)
        </span>
      );
    case 'weak':
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 type-label font-semibold">
          Weak (&lt; 0.4)
        </span>
      );
  }
}

export function JudgeCheckStudio({
  promptId,
  labelableAttempts,
  initialHumanLabels,
  initialJudgeChecks,
  heldOutRuns,
  versionNumberById,
  defaultProviders,
}: JudgeCheckStudioProps) {
  const router = useRouter();
  const [labelByAttemptId, setLabelByAttemptId] = useState<Record<string, HumanLabelValue>>(() => {
    const map: Record<string, HumanLabelValue> = {};
    for (const item of initialHumanLabels) {
      map[item.attemptId] = item.label;
    }
    return map;
  });

  const [filterMode, setFilterMode] = useState<'unlabeled' | 'all'>('unlabeled');
  const [cardIndex, setCardIndex] = useState(0);
  const [revealJudgeVerdict, setRevealJudgeVerdict] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [isSavingLabel, startLabelTransition] = useTransition();

  const [judgeChecks, setJudgeChecks] = useState<JudgeCheck[]>(initialJudgeChecks);
  const [latestDetails, setLatestDetails] = useState<{
    agreement: JudgeAgreementResult;
    orderSwap: FlipRateResult;
    repeat: FlipRateResult;
  } | null>(null);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});
  const [isRunningCheck, setIsRunningCheck] = useState(false);
  const [checkProgress, setCheckProgress] = useState<{ completed: number; total: number } | null>(
    null
  );
  const [checkError, setCheckError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const labeledCount = useMemo(
    () => Object.keys(labelByAttemptId).length,
    [labelByAttemptId]
  );

  const visibleCards = useMemo(() => {
    if (filterMode === 'all') return labelableAttempts;
    return labelableAttempts.filter((item) => !labelByAttemptId[item.attempt.id]);
  }, [filterMode, labelByAttemptId, labelableAttempts]);

  const safeIndex =
    visibleCards.length === 0 ? 0 : Math.min(cardIndex, visibleCards.length - 1);
  const activeCard = visibleCards[safeIndex] ?? null;
  const activeLabel = activeCard ? labelByAttemptId[activeCard.attempt.id] : undefined;

  const latestCheck = judgeChecks[0] ?? null;
  const targetProgressPct = Math.min(100, Math.round((labeledCount / 40) * 100));

  function handleSaveLabel(label: HumanLabelValue) {
    if (!activeCard || isSavingLabel) return;
    const attemptId = activeCard.attempt.id;
    setLabelError(null);

    startLabelTransition(async () => {
      try {
        await saveHumanLabel({
          attemptId,
          label,
          promptId,
        });
        setLabelByAttemptId((prev) => ({ ...prev, [attemptId]: label }));
        if (filterMode === 'all' && safeIndex + 1 < visibleCards.length) {
          setCardIndex((prev) => prev + 1);
        }
        router.refresh();
      } catch (err) {
        setLabelError(err instanceof Error ? err.message : 'Failed to save human label');
      }
    });
  }

  function handleSkip() {
    if (visibleCards.length <= 1) return;
    setCardIndex((prev) => (prev + 1) % visibleCards.length);
  }

  async function handleRunJudgeCheck() {
    if (labeledCount === 0 || isRunningCheck) return;

    setCheckError(null);
    setIsRunningCheck(true);
    setCheckProgress({ completed: 0, total: labeledCount });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await consumeNdjsonStream<JudgeCheckStreamEvent>(
        '/api/evals/judge-check',
        {
          promptId,
          ...overrides,
        },
        (event) => {
          if (event.type === 'start') {
            setCheckProgress({ completed: 0, total: event.total });
          } else if (event.type === 'progress') {
            setCheckProgress({ completed: event.completed, total: event.total });
          } else if (event.type === 'done') {
            setJudgeChecks((prev) => [event.judgeCheck, ...prev]);
            setLatestDetails(event.details);
            router.refresh();
          }
        },
        controller.signal
      );
    } catch (err) {
      if (isAbortError(err)) {
        setCheckError('Judge check cancelled.');
      } else {
        setCheckError(err instanceof Error ? err.message : 'Judge check failed');
      }
    } finally {
      abortRef.current = null;
      setIsRunningCheck(false);
    }
  }

  const checkProgressPct =
    checkProgress && checkProgress.total > 0
      ? Math.min(100, Math.round((checkProgress.completed / checkProgress.total) * 100))
      : 0;

  return (
    <div className="space-y-6 font-sans">
      <HeldOutWarningBanner count={heldOutRuns.length} />

      {/* Section 1: Human Labeling */}
      <section className="panel p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Human Labeling</h2>
            <p className="type-small text-zinc-400">
              Hand-label ~40 saved model outputs to measure how closely the AI judge agrees with
              your judgment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center bg-bg-page p-1 rounded-lg border border-zinc-800 type-label">
              <button
                type="button"
                onClick={() => {
                  setFilterMode('unlabeled');
                  setCardIndex(0);
                }}
                className={`min-h-9 px-3 rounded-md font-semibold tab-interactive ${
                  filterMode === 'unlabeled'
                    ? 'bg-blue-500/15 text-blue-200'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Unlabeled
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterMode('all');
                  setCardIndex(0);
                }}
                className={`min-h-9 px-3 rounded-md font-semibold tab-interactive ${
                  filterMode === 'all'
                    ? 'bg-bg-panel text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                All ({labelableAttempts.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRevealJudgeVerdict((prev) => !prev)}
              className="btn-secondary"
            >
              {revealJudgeVerdict ? (
                <EyeOff className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Eye className="w-4 h-4" strokeWidth={1.5} />
              )}
              <span>{revealJudgeVerdict ? 'Hide AI verdict' : 'Reveal AI verdict'}</span>
            </button>
          </div>
        </div>

        {/* Progress toward ~40 labels */}
        <div className="space-y-2 border-t border-zinc-800/80 pt-4">
          <div className="flex items-center justify-between type-small">
            <span className="text-zinc-300">Calibration sample progress</span>
            <span className="type-number text-zinc-200 font-semibold">
              {labeledCount} / 40 recommended labels
            </span>
          </div>
          <div className="h-2 rounded-full bg-bg-panel overflow-hidden border border-zinc-800">
            <div
              className="h-full bg-emerald-500/70 transition-all duration-150"
              style={{ width: `${targetProgressPct}%` }}
            />
          </div>
        </div>

        {labelError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 type-small text-rose-200"
          >
            {labelError}
          </div>
        )}

        {labelableAttempts.length === 0 ? (
          <div className="border-t border-zinc-800/80 pt-6 text-center space-y-3">
            <p className="type-small text-zinc-400">
              No saved model outputs yet. Run at least one evaluation in Tests before labeling
              outputs.
            </p>
            <Link href={`/dashboard/prompts/${promptId}/tests`} className="btn-primary">
              Go to Tests
            </Link>
          </div>
        ) : !activeCard ? (
          <div className="border-t border-zinc-800/80 pt-6 text-center space-y-3">
            <p className="type-small text-zinc-300">
              All {labelableAttempts.length} saved attempts are labeled.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterMode('all');
                setCardIndex(0);
              }}
              className="btn-secondary"
            >
              Review all labeled attempts
            </button>
          </div>
        ) : (
          <div className="border-t border-zinc-800/80 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="type-small font-semibold text-zinc-100">
                  {activeCard.testCaseName}
                </span>
                <span className="type-label bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-md">
                  v{activeCard.versionNumber} · Run #{activeCard.attempt.runNumber}
                </span>
                {activeLabel ? (
                  <span
                    className={`type-label px-2 py-0.5 rounded-md border font-semibold ${
                      activeLabel === 'pass'
                        ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                    }`}
                  >
                    Human: {activeLabel}
                  </span>
                ) : (
                  <span className="type-label px-2 py-0.5 rounded-md border bg-bg-panel border-zinc-800 text-zinc-400">
                    Unlabeled
                  </span>
                )}
                {revealJudgeVerdict && (
                  <span className="type-label px-2 py-0.5 rounded-md border bg-bg-panel border-zinc-700 text-zinc-300">
                    AI judge: {activeCard.attempt.status}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 type-label text-zinc-400 type-number">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => setCardIndex((prev) => Math.max(0, prev - 1))}
                  aria-label="Previous attempt"
                  className="btn-ghost px-2.5 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <span>
                  {safeIndex + 1} of {visibleCards.length}
                </span>
                <button
                  type="button"
                  disabled={safeIndex >= visibleCards.length - 1}
                  onClick={() =>
                    setCardIndex((prev) => Math.min(visibleCards.length - 1, prev + 1))
                  }
                  aria-label="Next attempt"
                  className="btn-ghost px-2.5 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-bg-panel border border-zinc-800/80 rounded-lg p-4 space-y-1.5">
                <div className="type-label text-zinc-400">Input</div>
                <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                  {activeCard.inputText}
                </pre>
              </div>
              <div className="bg-bg-panel border border-zinc-800/80 rounded-lg p-4 space-y-1.5">
                <div className="type-label text-zinc-400">Expected criteria</div>
                <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                  {activeCard.expectedCriteria}
                </pre>
              </div>
            </div>

            <div className="bg-bg-panel border border-zinc-800/80 rounded-lg p-4 space-y-1.5">
              <div className="type-label text-zinc-400">Actual output</div>
              <pre className="font-mono text-xs text-zinc-100 whitespace-pre-wrap break-words max-h-64 overflow-y-auto">
                {activeCard.attempt.actualOutput ?? ''}
              </pre>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isSavingLabel}
                onClick={() => handleSaveLabel('pass')}
                className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20 font-semibold type-small btn-interactive disabled:opacity-50"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>Pass</span>
              </button>
              <button
                type="button"
                disabled={isSavingLabel}
                onClick={() => handleSaveLabel('fail')}
                className="btn-danger px-5 btn-interactive disabled:opacity-50"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
                <span>Fail</span>
              </button>
              <button
                type="button"
                disabled={isSavingLabel || visibleCards.length <= 1}
                onClick={handleSkip}
                className="btn-secondary btn-interactive disabled:opacity-50"
              >
                <SkipForward className="w-4 h-4" strokeWidth={1.5} />
                <span>Skip</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Judge Calibration Check */}
      <section className="panel p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Judge Agreement &amp; Consistency Check</h2>
            <p className="type-small text-zinc-400">
              Runs 3 judge calls per labeled attempt (normal, order-swap, plain repeat) to report
              Cohen&apos;s Kappa and flip rates.
            </p>
          </div>
          <div className="shrink-0">
            {isRunningCheck ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="btn-danger btn-interactive"
              >
                <Square className="w-4 h-4" strokeWidth={1.5} />
                <span>Stop check</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={labeledCount === 0}
                onClick={handleRunJudgeCheck}
                className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                <span>Run Judge Check ({labeledCount} labeled)</span>
              </button>
            )}
          </div>
        </div>

        <ProviderOverridesControl
          defaultProviders={defaultProviders}
          value={overrides}
          onChange={setOverrides}
          judgeOnly
          disabled={isRunningCheck}
        />

        {checkProgress && isRunningCheck && (
          <div className="space-y-2 border-t border-zinc-800/80 pt-4">
            <div className="flex items-center justify-between type-small">
              <span className="text-zinc-300">
                Running normal, order-swap, and repeat judge passes...
              </span>
              <span className="type-number text-blue-300 font-semibold">
                {checkProgress.completed} / {checkProgress.total} ({checkProgressPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-bg-panel overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-blue-500/70 transition-all duration-150"
                style={{ width: `${checkProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {checkError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 type-small text-rose-200"
          >
            {checkError}
          </div>
        )}

        {latestCheck && (
          <div className="border-t border-zinc-800/80 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="type-small text-zinc-300">
                  Latest check on{' '}
                  <span className="font-semibold text-zinc-100">{latestCheck.judgeModel}</span> (
                  {latestCheck.sampleSize} valid pairs)
                </span>
                <KappaBandBadge kappa={latestCheck.cohensKappa} />
              </div>
              <CostDurationSummary
                tokensIn={latestCheck.tokensIn}
                tokensOut={latestCheck.tokensOut}
                durationMs={latestCheck.durationMs}
              />
            </div>

            {latestDetails &&
              (latestDetails.agreement.errorCount > 0 ||
                latestDetails.orderSwap.errorCount > 0 ||
                latestDetails.repeat.errorCount > 0) && (
                <p className="type-small text-amber-300">
                  Excluded judge errors: {latestDetails.agreement.errorCount} agreement,{' '}
                  {latestDetails.orderSwap.errorCount} order-swap,{' '}
                  {latestDetails.repeat.errorCount} repeat.
                </p>
              )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-lg border border-zinc-800/90 bg-zinc-800/90 overflow-hidden">
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Raw agreement</div>
                <div className="type-number text-2xl text-zinc-100 mt-1">
                  {formatPercent(latestCheck.rawAgreement)}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Cohen&apos;s Kappa</div>
                <div
                  className={`type-number text-2xl mt-1 ${
                    latestCheck.cohensKappa < 0.4 ? 'text-rose-300' : 'text-emerald-300'
                  }`}
                >
                  {latestCheck.cohensKappa.toFixed(2)}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Order-swap flip rate</div>
                <div className="type-number text-2xl text-zinc-100 mt-1">
                  {formatPercent(latestCheck.orderSwapFlipRate)}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Plain repeat flip rate</div>
                <div className="type-number text-2xl text-zinc-100 mt-1">
                  {formatPercent(latestCheck.repeatFlipRate)}
                </div>
              </div>
            </div>
          </div>
        )}

        {judgeChecks.length > 0 && (
          <div className="border-t border-zinc-800/80 pt-4 space-y-3">
            <h3 className="type-label text-zinc-300 font-semibold">
              Judge Check History ({judgeChecks.length})
            </h3>
            <div className="overflow-x-auto border border-zinc-800/90 rounded-lg">
              <table className="w-full text-left type-small">
                <thead className="bg-bg-panel border-b border-zinc-800/90">
                  <tr>
                    <th className="p-3 type-label text-zinc-400">Judge model</th>
                    <th className="p-3 type-label text-zinc-400">Sample</th>
                    <th className="p-3 type-label text-zinc-400">Agreement</th>
                    <th className="p-3 type-label text-zinc-400">Kappa</th>
                    <th className="p-3 type-label text-zinc-400">Swap flip</th>
                    <th className="p-3 type-label text-zinc-400">Repeat flip</th>
                    <th className="p-3 type-label text-zinc-400">Cost &amp; time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {judgeChecks.map((jc) => (
                    <tr key={jc.id}>
                      <td className="p-3 text-zinc-100">{jc.judgeModel}</td>
                      <td className="p-3 type-number text-zinc-300">{jc.sampleSize}</td>
                      <td className="p-3 type-number text-zinc-300">
                        {formatPercent(jc.rawAgreement)}
                      </td>
                      <td className="p-3 type-number text-zinc-100 font-semibold">
                        {jc.cohensKappa.toFixed(2)}
                      </td>
                      <td className="p-3 type-number text-zinc-300">
                        {formatPercent(jc.orderSwapFlipRate)}
                      </td>
                      <td className="p-3 type-number text-zinc-300">
                        {formatPercent(jc.repeatFlipRate)}
                      </td>
                      <td className="p-3">
                        <CostDurationSummary
                          tokensIn={jc.tokensIn}
                          tokensOut={jc.tokensOut}
                          durationMs={jc.durationMs}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Held-Out Run Audit Log */}
      <section className="panel p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">
              Held-Out Run Log ({heldOutRuns.length})
            </h2>
            <p className="type-small text-zinc-400">
              Every held-out evaluation is recorded to keep verification honest.
            </p>
          </div>
          {heldOutRuns.length > 1 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-amber-500/10 border-amber-500/20 text-amber-300 type-label font-semibold">
              Multiple runs logged ({heldOutRuns.length})
            </span>
          )}
        </div>

        {heldOutRuns.length === 0 ? (
          <p className="type-small text-zinc-500 border-t border-zinc-800/80 pt-4">
            No held-out evaluations have been run yet. Keep tuning on dev until ready for final
            verification.
          </p>
        ) : (
          <div className="overflow-x-auto border border-zinc-800/90 rounded-lg">
            <table className="w-full text-left type-small">
              <thead className="bg-bg-panel border-b border-zinc-800/90">
                <tr>
                  <th className="p-3 type-label text-zinc-400">Run #</th>
                  <th className="p-3 type-label text-zinc-400">Version</th>
                  <th className="p-3 type-label text-zinc-400">Type</th>
                  <th className="p-3 type-label text-zinc-400">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {heldOutRuns.map((run, idx) => (
                  <tr key={run.id}>
                    <td className="p-3 type-number text-zinc-300">
                      #{heldOutRuns.length - idx}
                    </td>
                    <td className="p-3 text-zinc-100 font-medium">
                      v{versionNumberById[run.versionId] ?? '?'}
                    </td>
                    <td className="p-3 text-zinc-300">
                      {run.compareReportId ? 'Compare report' : 'Single version run'}
                    </td>
                    <td className="p-3 type-number text-zinc-400">
                      {new Date(run.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
