'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Square } from 'lucide-react';
import {
  getKappaBand,
  type FlipRateResult,
  type HeldOutRun,
  type HumanLabel,
  type HumanLabelValue,
  type JudgeAgreementResult,
  type JudgeCheck,
} from '@gfp/core';
import type { EvalProviderConfig, ProviderOverrides } from '@/lib/ai-provider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { KappaGauge } from './eval-charts';
import {
  CostDurationSummary,
  HeldOutWarningBanner,
  ProviderOverridesControl,
  formatPercent,
  getKappaDisplayMeta,
} from './eval-ui';
import { LabelOutputsDeck, type LabelableAttemptItem } from './label-outputs-deck';
import { useEvalStream } from './use-eval-stream';

export type { LabelableAttemptItem };

interface JudgeCheckDetails {
  agreement: JudgeAgreementResult;
  orderSwap: FlipRateResult;
  usage: { calls: number; tokensInKnown: number; tokensOutKnown: number };
}

type JudgeCheckStreamEvent =
  | { type: 'start'; total: number; judgeModel: string }
  | { type: 'progress'; completed: number; total: number; attemptId: string }
  | { type: 'done'; judgeCheck: JudgeCheck; details: JudgeCheckDetails };

interface JudgeCheckStudioProps {
  promptId: string;
  labelableAttempts: LabelableAttemptItem[];
  initialHumanLabels: Pick<HumanLabel, 'attemptId' | 'label'>[];
  initialJudgeChecks: JudgeCheck[];
  heldOutRuns: HeldOutRun[];
  versionNumberById: Record<string, number>;
  defaultProviders: EvalProviderConfig;
}

function KappaBandBadge({ kappa }: { kappa: number }) {
  const meta = getKappaDisplayMeta(kappa);
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold ${meta.badgeClass}`}>
      {meta.rangeLabel}
    </span>
  );
}

function CalibrationSample({
  validPairs,
  excluded,
}: {
  validPairs: number | undefined;
  excluded: number | undefined;
}) {
  return (
    <p className="type-small text-zinc-400 mt-1">
      {validPairs === undefined
        ? 'Valid pair count unavailable'
        : `${validPairs} valid ${validPairs === 1 ? 'pair' : 'pairs'}`}
      {' · '}
      {excluded === undefined
        ? 'Excluded count unavailable'
        : `${excluded} excluded for judge errors`}
    </p>
  );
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

  const [judgeChecks, setJudgeChecks] = useState<JudgeCheck[]>(initialJudgeChecks);
  const [latestDetails, setLatestDetails] = useState<JudgeCheckDetails | null>(null);
  const [overrides, setOverrides] = useState<ProviderOverrides>({});
  const [checkProgress, setCheckProgress] = useState<{ completed: number; total: number } | null>(
    null
  );

  const {
    isRunning: isRunningCheck,
    error: checkError,
    startStream,
    stopStream,
  } = useEvalStream();

  const labeledCount = useMemo(
    () => Object.keys(labelByAttemptId).length,
    [labelByAttemptId]
  );

  const handleLabelSaved = useCallback((attemptId: string, label: HumanLabelValue) => {
    setLabelByAttemptId((prev) => ({ ...prev, [attemptId]: label }));
  }, []);

  const latestCheck = judgeChecks[0] ?? null;
  const orderSwapRate = latestDetails?.orderSwap.validPairs
    ? latestDetails.orderSwap.flipRate
    : null;
  const usage = latestDetails?.usage;
  const recentUsage = usage && {
    tokensInPartial: usage.tokensInKnown > 0 && usage.tokensInKnown < usage.calls,
    tokensOutPartial: usage.tokensOutKnown > 0 && usage.tokensOutKnown < usage.calls,
  };

  async function handleRunJudgeCheck() {
    if (labeledCount === 0) return;

    await startStream<JudgeCheckStreamEvent>({
      url: '/api/evals/judge-check',
      body: { promptId, ...overrides },
      cancelMessage: 'Judge check cancelled.',
      defaultErrorMessage: 'Judge check failed',
      onBeforeStart: () => setCheckProgress({ completed: 0, total: labeledCount }),
      onEvent: (event) => {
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
    });
  }

  const checkProgressPct =
    checkProgress && checkProgress.total > 0
      ? Math.min(100, Math.round((checkProgress.completed / checkProgress.total) * 100))
      : 0;

  return (
    <div className="space-y-5 font-sans">
      <HeldOutWarningBanner count={heldOutRuns.length} />

      <LabelOutputsDeck
        promptId={promptId}
        labelableAttempts={labelableAttempts}
        labelByAttemptId={labelByAttemptId}
        onLabelSaved={handleLabelSaved}
      />

      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Judge Agreement &amp; Consistency Check</h2>
            <p className="type-small text-zinc-400">
              Re-grades your labelled outputs in normal and swapped order to measure agreement (κ) and
              order-swap flip rate.
            </p>
          </div>
          <div className="shrink-0">
            {isRunningCheck ? (
              <button type="button" onClick={stopStream} className="btn-danger btn-interactive">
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
          <div className="space-y-2.5 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between type-small">
              <span className="text-zinc-300">Running normal and order-swap judge passes...</span>
              <span className="font-mono text-xs text-blue-300 font-semibold tabular-nums">
                {checkProgress.completed} / {checkProgress.total} ({checkProgressPct}%)
              </span>
            </div>
            <Progress
              value={checkProgressPct}
              className="h-2 bg-bg-panel border border-white/10 [&_[data-slot=progress-indicator]]:bg-primary"
            />
          </div>
        )}

        {checkError && (
          <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3.5 text-rose-200">
            <AlertDescription className="type-small text-rose-200">{checkError}</AlertDescription>
          </Alert>
        )}

        {latestCheck && (
          <div className="border-t border-white/10 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="type-small text-zinc-300">
                  Latest check on{' '}
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {latestCheck.judgeModel}
                  </span>
                </span>
                {latestCheck.sampleSize > 0 && <KappaBandBadge kappa={latestCheck.cohensKappa} />}
              </div>
              <CostDurationSummary
                tokensIn={latestCheck.tokensIn}
                tokensOut={latestCheck.tokensOut}
                durationMs={latestCheck.durationMs}
                {...recentUsage}
              />
            </div>

            {!latestDetails && (latestCheck.tokensIn !== null || latestCheck.tokensOut !== null) && (
              <p className="type-small text-zinc-400">Token coverage is unavailable for this saved check.</p>
            )}

            {latestCheck.sampleSize > 0 && (
              <div className="bg-bg-panel border border-white/10 rounded-lg p-4">
                <KappaGauge kappa={latestCheck.cohensKappa} band={getKappaBand(latestCheck.cohensKappa)} />
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-3 gap-px rounded-lg border border-white/10 bg-white/10 overflow-hidden">
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Raw agreement</div>
                <div className="type-number text-2xl text-zinc-100 mt-1">
                  {latestCheck.sampleSize > 0 ? formatPercent(latestCheck.rawAgreement) : '—'}
                </div>
                <CalibrationSample
                  validPairs={latestCheck.sampleSize}
                  excluded={latestDetails?.agreement.errorCount}
                />
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Cohen&apos;s Kappa</div>
                <div className={`type-number text-2xl mt-1 ${getKappaDisplayMeta(latestCheck.cohensKappa).textClass}`}>
                  {latestCheck.sampleSize > 0 ? latestCheck.cohensKappa.toFixed(2) : '—'}
                </div>
              </div>
              <div className="bg-bg-panel p-3.5">
                <div className="type-label text-zinc-400">Order-swap flip rate</div>
                <div
                  className={`type-number text-2xl mt-1 ${
                    (orderSwapRate ?? 0) > 0.15 ? 'text-orange-300' : 'text-zinc-100'
                  }`}
                >
                  {formatPercent(orderSwapRate)}
                </div>
                <CalibrationSample
                  validPairs={latestDetails?.orderSwap.validPairs}
                  excluded={latestDetails?.orderSwap.errorCount}
                />
              </div>
            </div>
          </div>
        )}

        {judgeChecks.length > 0 && (
          <div className="border-t border-white/10 pt-4 space-y-3">
            <h3 className="type-label text-zinc-300 font-semibold">
              Judge Check History ({judgeChecks.length})
            </h3>
            {(judgeChecks.length > 1 || !latestDetails) && (
              <p className="type-small text-zinc-400">Saved token subtotals may be partial.</p>
            )}
            <div className="border border-white/10 rounded-lg overflow-hidden">
              <Table className="type-small">
                <TableHeader className="bg-bg-panel border-b border-white/10">
                  <TableRow className="border-white/10 hover:bg-transparent">
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Judge model</TableHead>
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Agreement sample</TableHead>
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Agreement</TableHead>
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Kappa</TableHead>
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Swap flip</TableHead>
                    <TableHead className="p-3 type-label text-zinc-400 h-auto">Cost &amp; time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-white/10">
                  {judgeChecks.map((jc) => (
                    <TableRow key={jc.id} className="border-white/10 hover:bg-bg-panel/60">
                      <TableCell className="p-3 font-mono text-xs text-zinc-100">{jc.judgeModel}</TableCell>
                      <TableCell className="p-3 font-mono text-xs text-zinc-300 tabular-nums">{jc.sampleSize}</TableCell>
                      <TableCell className="p-3 font-mono text-xs text-zinc-300 tabular-nums">
                        {jc.sampleSize > 0 ? formatPercent(jc.rawAgreement) : '—'}
                      </TableCell>
                      <TableCell className="p-3 font-mono text-xs text-zinc-100 font-semibold tabular-nums">
                        {jc.sampleSize > 0 ? jc.cohensKappa.toFixed(2) : '—'}
                      </TableCell>
                      <TableCell className="p-3 font-mono text-xs text-zinc-300 tabular-nums">
                        {formatPercent(jc.id === latestCheck?.id ? orderSwapRate : null)}
                      </TableCell>
                      <TableCell className="p-3">
                        <CostDurationSummary
                          tokensIn={jc.tokensIn}
                          tokensOut={jc.tokensOut}
                          durationMs={jc.durationMs}
                          {...(jc.id === latestCheck?.id ? recentUsage : undefined)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </section>

      <section className="panel border-white/10 p-4 md:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <h2 className="type-h3 text-zinc-100">Held-Out Run Log ({heldOutRuns.length})</h2>
            <p className="type-small text-zinc-400">
              Tracks every time you checked the final (held-out) test set.
            </p>
          </div>
          {heldOutRuns.length > 1 && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md border bg-yellow-500/10 border-yellow-500/20 text-yellow-300 type-label font-semibold">
              Multiple runs logged ({heldOutRuns.length})
            </span>
          )}
        </div>

        {heldOutRuns.length === 0 ? (
          <p className="type-small text-zinc-500 border-t border-white/10 pt-4">
            No held-out evaluations have been run yet. Keep tuning on dev until ready for final verification.
          </p>
        ) : (
          <div className="border border-white/10 rounded-lg overflow-hidden">
            <Table className="type-small">
              <TableHeader className="bg-bg-panel border-b border-white/10">
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="p-3 type-label text-zinc-400 h-auto">Run #</TableHead>
                  <TableHead className="p-3 type-label text-zinc-400 h-auto">Version</TableHead>
                  <TableHead className="p-3 type-label text-zinc-400 h-auto">Type</TableHead>
                  <TableHead className="p-3 type-label text-zinc-400 h-auto">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-white/10">
                {heldOutRuns.map((run, idx) => (
                  <TableRow key={run.id} className="border-white/10 hover:bg-bg-panel/60">
                    <TableCell className="p-3 font-mono text-xs text-zinc-300 tabular-nums">
                      #{heldOutRuns.length - idx}
                    </TableCell>
                    <TableCell className="p-3 font-mono text-xs text-zinc-100 font-medium tabular-nums">
                      v{versionNumberById[run.versionId] ?? '?'}
                    </TableCell>
                    <TableCell className="p-3 text-zinc-300">
                      {run.compareReportId ? 'Compare report' : 'Single version run'}
                    </TableCell>
                    <TableCell className="p-3 font-mono text-xs text-zinc-400 tabular-nums">
                      {new Date(run.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
