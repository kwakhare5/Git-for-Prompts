'use client';

import type { CompareReport, CompareResult, CompareVerdict, TestCase, Version } from '@gfp/core';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AttemptStackBar, BootstrapForestPlot } from './eval-charts';
import {
  CostDurationSummary,
  VerdictBadge,
  formatPercent,
  formatSignedPoints,
  type EvalRunPlan,
} from './eval-ui';

const VERDICT_BANNER_BORDER: Record<CompareVerdict, string> = {
  BETTER: 'border-emerald-500/35',
  WORSE: 'border-red-500/35',
  UNRELIABLE: 'border-orange-500/35',
  CANT_TELL: 'border-white/10',
};

export function CompareResultPanel({
  activeResult,
  versionMap,
  caseMap,
}: {
  activeResult: CompareResult;
  plan?: EvalRunPlan | null;
  versionMap: Map<string, Version>;
  caseMap: Map<string, TestCase>;
}) {
  return (
    <section className={`panel p-4 md:p-5 space-y-4 ${VERDICT_BANNER_BORDER[activeResult.verdict]}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <VerdictBadge verdict={activeResult.verdict} />
            {activeResult.pairedCases >= 2 && (
              <span className="type-h3 text-zinc-100 font-mono tabular-nums">
                {formatSignedPoints(activeResult.gapPoints)} points
              </span>
            )}
          </div>
          <p className="type-small text-zinc-400">
            v{versionMap.get(activeResult.versionAId)?.versionNumber ?? '?'} vs v
            {versionMap.get(activeResult.versionBId)?.versionNumber ?? '?'} on{' '}
            {activeResult.split === 'held_out' ? 'final tests' : 'dev tests'} ({activeResult.pairedCases}/
            {activeResult.totalCases} paired cases, {activeResult.runsPerCase} runs/case)
          </p>
          {activeResult.insufficientCoverage && (
            <p className="type-small text-amber-200">
              A decisive verdict requires 10 paired cases and 90% of the selected cases.
            </p>
          )}
          <p className="type-small text-zinc-400">
            Missing attempts A / B:{' '}
            {activeResult.totalCases * activeResult.runsPerCase - activeResult.totalAttemptsA}
            {' / '}
            {activeResult.totalCases * activeResult.runsPerCase - activeResult.totalAttemptsB}
          </p>
        </div>
        <CostDurationSummary
          tokensIn={activeResult.totalTokensIn}
          tokensOut={activeResult.totalTokensOut}
          tokensInPartial={activeResult.tokensInPartial}
          tokensOutPartial={activeResult.tokensOutPartial}
          durationMs={activeResult.totalDurationMs}
        />
      </div>

      {activeResult.pairedCases >= 2 && (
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
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-lg border border-white/10 bg-white/10 overflow-hidden">
        <div className="bg-bg-panel p-3.5">
          <div className="type-label text-zinc-400">Version A pass rate</div>
          <div className="type-number text-2xl text-zinc-100 mt-1">
            {activeResult.pairedCases === 0 ? '—' : formatPercent(activeResult.passRateA)}
          </div>
        </div>
        <div className="bg-bg-panel p-3.5">
          <div className="type-label text-zinc-400">Version B pass rate</div>
          <div className="type-number text-2xl text-zinc-100 mt-1">
            {activeResult.pairedCases === 0 ? '—' : formatPercent(activeResult.passRateB)}
          </div>
        </div>
        <div className="bg-bg-panel p-3.5">
          <div className="type-label text-zinc-400">Version A errors</div>
          <div
            className={`type-number text-2xl mt-1 ${
              activeResult.errorCountA > 0 ? 'text-orange-300' : 'text-zinc-100'
            }`}
          >
            {activeResult.errorCountA} / {activeResult.totalAttemptsA}
          </div>
        </div>
        <div className="bg-bg-panel p-3.5">
          <div className="type-label text-zinc-400">Version B errors</div>
          <div
            className={`type-number text-2xl mt-1 ${
              activeResult.errorCountB > 0 ? 'text-orange-300' : 'text-zinc-100'
            }`}
          >
            {activeResult.errorCountB} / {activeResult.totalAttemptsB}
          </div>
        </div>
      </div>

      <div className="border border-white/10 rounded-lg overflow-hidden">
        <Table className="type-small">
          <TableHeader className="bg-bg-panel border-b border-white/10">
            <TableRow className="border-white/10 hover:bg-transparent">
              <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Test case</TableHead>
              <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Version A</TableHead>
              <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Version B</TableHead>
              <TableHead className="p-3.5 type-label text-zinc-400 text-right h-auto">Delta</TableHead>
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
                        <span className="font-mono text-xs text-orange-300 tabular-nums">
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
                        <span className="font-mono text-xs text-orange-300 tabular-nums">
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
  );
}

export function CompareHistorySection({
  reports,
  versionMap,
}: {
  reports: CompareReport[];
  versionMap: Map<string, Version>;
}) {
  return (
    <section className="panel border-white/10 p-4 md:p-5 space-y-4">
      <div className="space-y-1">
        <h2 className="type-h3 text-zinc-100">Compare history ({reports.length})</h2>
        <p className="type-small text-zinc-400">
          Saved verdicts and error rates. Coverage, intervals, and token completeness are available
          in the live result.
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
                <TableHead className="p-3.5 type-label text-zinc-400 h-auto">Errors (A / B)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-white/10">
              {reports.map((report) => {
                const vA = versionMap.get(report.versionAId);
                const vB = versionMap.get(report.versionBId);
                return (
                  <TableRow key={report.id} className="border-white/10 hover:bg-bg-panel/60">
                    <TableCell className="p-3.5 text-zinc-100 font-mono text-xs font-medium whitespace-nowrap tabular-nums">
                      v{vA?.versionNumber ?? '?'} → v{vB?.versionNumber ?? '?'} ({report.runsPerCase}x)
                    </TableCell>
                    <TableCell className="p-3.5 text-zinc-400 whitespace-nowrap">
                      {report.split === 'held_out' ? 'final' : 'dev'}
                    </TableCell>
                    <TableCell className="p-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <VerdictBadge verdict={report.verdict} />
                        {report.weakJudgeWarning && (
                          <span className="type-label text-orange-300">Weak judge</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="p-3.5 font-mono text-xs text-zinc-400 whitespace-nowrap tabular-nums">
                      {formatPercent(report.errorRateA)} / {formatPercent(report.errorRateB)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}
