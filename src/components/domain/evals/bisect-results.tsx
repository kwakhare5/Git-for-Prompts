'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import type {
  AttemptCostSummary,
  BisectResult,
  BisectStep,
  FieldWordDiff,
  WordDiffSegment,
} from '@gfp/core';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { BisectStepRail } from './eval-charts';
import {
  CostDurationSummary,
  VerdictBadge,
  formatPercent,
  formatSignedPoints,
  type EvalRunPlan,
} from './eval-ui';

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
              <ins key={idx} className="no-underline bg-emerald-500/20 text-emerald-200 px-0.5 rounded">
                {seg.value}
              </ins>
            );
          }
          if (seg.type === 'removed') {
            return (
              <del key={idx} className="bg-red-500/20 text-red-200 line-through px-0.5 rounded">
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

export function BisectResults({
  promptId,
  result,
  steps,
  costs,
}: {
  promptId: string;
  result: BisectResult | null;
  steps: BisectStep[];
  costs: AttemptCostSummary | null;
  plan?: EvalRunPlan | null;
  isRunning?: boolean;
}) {
  const displayedSteps = result ? result.steps : steps;
  const culpritVersionNumber =
    result && result.status === 'found' ? result.culpritVersion.versionNumber : null;

  return (
    <>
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

      {result && result.status !== 'found' && (
        <Alert className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 md:p-5 text-yellow-200">
          <AlertTriangle className="w-5 h-5 text-yellow-300" strokeWidth={1.5} />
          <AlertTitle className="type-h3 text-yellow-200">
            {result.status === 'no_single_bad_edit'
              ? 'No single bad edit found'
              : result.status === 'stopped_unreliable'
                ? `Stopped at v${result.stoppedAtVersion.versionNumber}: unreliable (over 10% errors)`
                : `Stopped at v${result.stoppedAtVersion.versionNumber}: can't tell`}
          </AlertTitle>
          <AlertDescription className="type-small text-yellow-300/90 mt-1">
            {result.status === 'no_single_bad_edit'
              ? 'The tested adjacent edits did not individually explain the measured drop.'
              : result.message}
          </AlertDescription>
        </Alert>
      )}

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

          <BisectStepRail steps={displayedSteps} culpritVersionNumber={culpritVersionNumber} />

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
                    <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Gap (95% CI)</TableHead>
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
                          <>
                            {formatSignedPoints(step.result.gapPoints)} pts (
                            {formatSignedPoints(step.result.ciLow)} to{' '}
                            {formatSignedPoints(step.result.ciHigh)})
                          </>
                        ) : (
                          'Unavailable'
                        )}
                      </TableCell>
                      <TableCell className="p-3.5 font-mono text-xs text-zinc-300 whitespace-nowrap tabular-nums">
                        {step.result.pairedCases > 0 ? (
                          <>
                            {formatPercent(step.result.passRateA)} →{' '}
                            {formatPercent(step.result.passRateB)}
                          </>
                        ) : (
                          'Unavailable'
                        )}
                        <div>
                          {step.result.pairedCases}/{step.result.totalCases} paired cases
                        </div>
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
    </>
  );
}
