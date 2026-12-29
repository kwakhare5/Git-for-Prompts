'use client';

import { ChevronDown, ChevronRight, Trash2 } from 'lucide-react';
import type { Attempt, CaseEvalSummary, TestCase, TestSplit } from '@gfp/core';
import { AttemptStackBar } from './eval-charts';
import { CostDurationSummary } from './eval-ui';

function AttemptStatusBadge({ status }: { status: Attempt['status'] }) {
  if (status === 'pass') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-emerald-500/10 border-emerald-500/20 text-emerald-300 text-xs font-semibold">
        Pass
      </span>
    );
  }
  if (status === 'fail') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-rose-500/10 border-rose-500/20 text-rose-300 text-xs font-semibold">
        Fail
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-orange-500/10 border-orange-500/20 text-orange-300 text-xs font-semibold">
      Error
    </span>
  );
}

function SplitBadge({ split }: { split: TestSplit }) {
  if (split === 'held_out') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-yellow-500/10 border-yellow-500/20 text-yellow-300 text-xs font-medium">
        final tests
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md border bg-blue-500/10 border-blue-500/20 text-blue-300 text-xs font-medium">
      dev
    </span>
  );
}

interface TestCaseRowProps {
  testCase: TestCase;
  caseSummary: CaseEvalSummary<Attempt>;
  isExpanded: boolean;
  isConfirmingDelete: boolean;
  isMutating: boolean;
  onToggleExpand: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
}

export function TestCaseRow({
  testCase: tc,
  caseSummary,
  isExpanded,
  isConfirmingDelete,
  isMutating,
  onToggleExpand,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: TestCaseRowProps) {
  const validCount = caseSummary.passed + caseSummary.failed;

  return (
    <div className="py-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-start gap-2.5 text-left min-w-0 flex-1 min-h-11 py-1 cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0 mt-1" strokeWidth={1.5} />
          ) : (
            <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0 mt-1" strokeWidth={1.5} />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="type-small font-semibold text-zinc-100">{tc.name}</span>
              <SplitBadge split={tc.split} />
            </div>
            <p className="type-small text-zinc-400 line-clamp-1">{tc.inputText}</p>
          </div>
        </button>

        <div className="flex items-center gap-2.5 shrink-0 pl-6 sm:pl-0">
          {caseSummary.total > 0 ? (
            <div className="flex items-center gap-2.5">
              <AttemptStackBar
                passed={caseSummary.passed}
                failed={caseSummary.failed}
                errors={caseSummary.errors}
                height={8}
                className="w-24 hidden sm:block"
              />
              <span
                className={`inline-flex items-center px-2.5 py-1 rounded-md border font-mono text-xs font-semibold tabular-nums ${
                  validCount === 0
                    ? 'bg-zinc-500/10 border-white/10 text-zinc-300'
                    : caseSummary.passed === validCount
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                      : caseSummary.passed === 0
                        ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                        : 'bg-blue-500/10 border-blue-500/20 text-blue-300'
                }`}
              >
                {validCount > 0 ? `${caseSummary.passed}/${validCount} passed` : '0 valid'}
              </span>
              {caseSummary.errors > 0 && (
                <span className="inline-flex items-center px-2 py-1 rounded-md border bg-orange-500/10 border-orange-500/20 text-orange-300 font-mono text-xs tabular-nums">
                  {caseSummary.errors} error{caseSummary.errors === 1 ? '' : 's'}
                </span>
              )}
            </div>
          ) : (
            <span className="type-label text-zinc-500">Not run</span>
          )}

          {isConfirmingDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isMutating}
                onClick={onConfirmDelete}
                className="btn-danger px-2.5"
              >
                Confirm
              </button>
              <button type="button" onClick={onCancelDelete} className="btn-ghost px-2.5">
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label={`Delete test case ${tc.name}`}
              onClick={onRequestDelete}
              className="btn-ghost px-2.5 text-zinc-500 hover:text-rose-300"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="pl-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-bg-panel border border-white/10 rounded-lg p-3.5 space-y-1">
              <div className="type-label text-zinc-400">Input</div>
              <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words">
                {tc.inputText}
              </pre>
            </div>
            <div className="bg-bg-panel border border-white/10 rounded-lg p-3.5 space-y-1">
              <div className="type-label text-zinc-400">Expected criteria</div>
              <pre className="font-mono text-xs text-zinc-200 whitespace-pre-wrap break-words">
                {tc.expectedCriteria}
              </pre>
            </div>
          </div>

          {caseSummary.attempts.length > 0 && (
            <div className="space-y-2">
              <div className="type-label text-zinc-400">
                Latest {caseSummary.attempts.length} attempt
                {caseSummary.attempts.length === 1 ? '' : 's'}
              </div>
              <div className="divide-y divide-white/10 border border-white/10 rounded-lg bg-bg-panel">
                {caseSummary.attempts.map((attempt, idx) => (
                  <div key={attempt.id ?? `${tc.id}-${idx}`} className="p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-zinc-300 tabular-nums">
                          Run #{attempt.runNumber}
                        </span>
                        <AttemptStatusBadge status={attempt.status} />
                        {attempt.execModel && (
                          <span className="font-mono text-xs text-zinc-400">
                            {attempt.execModel}
                          </span>
                        )}
                      </div>
                      <CostDurationSummary
                        tokensIn={
                          attempt.execTokensIn !== null || attempt.judgeTokensIn !== null
                            ? (attempt.execTokensIn ?? 0) + (attempt.judgeTokensIn ?? 0)
                            : null
                        }
                        tokensOut={
                          attempt.execTokensOut !== null || attempt.judgeTokensOut !== null
                            ? (attempt.execTokensOut ?? 0) + (attempt.judgeTokensOut ?? 0)
                            : null
                        }
                        durationMs={
                          attempt.execDurationMs !== null || attempt.judgeDurationMs !== null
                            ? (attempt.execDurationMs ?? 0) + (attempt.judgeDurationMs ?? 0)
                            : null
                        }
                      />
                    </div>

                    {(attempt.judgeReason || attempt.errorMessage) && (
                      <p
                        className={`type-small ${
                          attempt.status === 'error' ? 'text-orange-300' : 'text-zinc-300'
                        }`}
                      >
                        {attempt.status === 'error' ? attempt.errorMessage : attempt.judgeReason}
                      </p>
                    )}

                    {attempt.actualOutput !== null && (
                      <pre className="font-mono text-xs text-zinc-300 bg-bg-page border border-white/10 rounded-md p-2.5 whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
                        {attempt.actualOutput}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
