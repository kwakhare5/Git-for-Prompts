'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  parseTestCasesImport,
  type Attempt,
  type CaseEvalSummary,
  type TestCase,
  type TestSplit,
} from '@gfp/core';
import {
  bulkImportTestCases,
  createTestCase,
  deleteTestCase,
  splitTestCases,
} from '@/lib/actions/test-cases';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AttemptStackBar } from './eval-charts';
import { CostDurationSummary } from './eval-ui';

interface TestCasesManagerProps {
  promptId: string;
  testCases: TestCase[];
  activeCases: TestCase[];
  devCount: number;
  heldOutCount: number;
  split: TestSplit;
  caseSummaries: CaseEvalSummary<Attempt>[];
  onTestCasesChange: (updater: (prev: TestCase[]) => TestCase[]) => void;
  actionError: string | null;
  actionSuccess: string | null;
  onActionError: (msg: string | null) => void;
  onActionSuccess: (msg: string | null) => void;
}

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

export function TestCasesManager({
  promptId,
  testCases,
  activeCases,
  devCount,
  heldOutCount,
  split,
  caseSummaries,
  onTestCasesChange,
  actionError,
  actionSuccess,
  onActionError,
  onActionSuccess,
}: TestCasesManagerProps) {
  const router = useRouter();
  const [activeForm, setActiveForm] = useState<'none' | 'create' | 'import'>('none');
  const [caseName, setCaseName] = useState('');
  const [inputText, setInputText] = useState('');
  const [expectedCriteria, setExpectedCriteria] = useState('');
  const [importText, setImportText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedCaseIds, setExpandedCaseIds] = useState<Record<string, boolean>>({});
  const [isMutating, startTransition] = useTransition();

  const hasBeenSplit = heldOutCount > 0;

  const importPreview = useMemo(() => {
    if (!importText.trim()) return { items: null, error: null };
    try {
      const items = parseTestCasesImport(importText);
      return { items, error: null };
    } catch (err) {
      return {
        items: null,
        error: err instanceof Error ? err.message : 'Unable to parse import',
      };
    }
  }, [importText]);

  function handleCreateCase(e: React.FormEvent) {
    e.preventDefault();
    onActionError(null);
    onActionSuccess(null);

    startTransition(async () => {
      try {
        const created = await createTestCase({
          promptId,
          name: caseName.trim(),
          inputText: inputText.trim(),
          expectedCriteria: expectedCriteria.trim(),
        });
        onTestCasesChange((prev) => [...prev, created]);
        setCaseName('');
        setInputText('');
        setExpectedCriteria('');
        setActiveForm('none');
        onActionSuccess(`Added "${created.name}" to dev split.`);
        router.refresh();
      } catch (err) {
        onActionError(err instanceof Error ? err.message : 'Failed to create test case');
      }
    });
  }

  function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    onActionError(null);
    onActionSuccess(null);

    if (!importPreview.items || importPreview.items.length === 0) {
      onActionError(importPreview.error ?? 'Paste JSON or CSV test cases first.');
      return;
    }

    const items = importPreview.items;
    startTransition(async () => {
      try {
        const created = await bulkImportTestCases({ promptId, testCases: items });
        onTestCasesChange((prev) => [...prev, ...created]);
        setImportText('');
        setActiveForm('none');
        onActionSuccess(`Imported ${created.length} test cases to dev split.`);
        router.refresh();
      } catch (err) {
        onActionError(err instanceof Error ? err.message : 'Failed to import test cases');
      }
    });
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImportText(await file.text());
    } catch {
      onActionError('Unable to read the selected file.');
    } finally {
      e.target.value = '';
    }
  }

  function handleSplitCases() {
    onActionError(null);
    onActionSuccess(null);

    startTransition(async () => {
      try {
        const result = await splitTestCases({ promptId });
        onActionSuccess(
          `Split ${result.total} test cases: ${result.devCount} dev and ${result.heldOutCount} final.`
        );
        router.refresh();
      } catch (err) {
        onActionError(err instanceof Error ? err.message : 'Failed to split test cases');
      }
    });
  }

  function handleDeleteCase(testCaseId: string) {
    onActionError(null);
    onActionSuccess(null);

    startTransition(async () => {
      try {
        await deleteTestCase({ testCaseId });
        onTestCasesChange((prev) => prev.filter((tc) => tc.id !== testCaseId));
        setConfirmDeleteId(null);
        router.refresh();
      } catch (err) {
        onActionError(err instanceof Error ? err.message : 'Failed to delete test case');
      }
    });
  }

  return (
    <section className="panel border-white/10 p-4 md:p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="type-h3 text-zinc-100">
            Test cases ({activeCases.length} in {split === 'held_out' ? 'final tests' : 'dev tests'})
          </h2>
          <p className="type-small text-zinc-400">
            {hasBeenSplit
              ? `Split locked (${devCount} dev · ${heldOutCount} final). New cases go to dev.`
              : 'All test cases start in dev. Split 50/50 once to lock a clean final check.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveForm((prev) => (prev === 'create' ? 'none' : 'create'))}
            className="btn-secondary btn-interactive"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Add case</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveForm((prev) => (prev === 'import' ? 'none' : 'import'))}
            className="btn-secondary btn-interactive"
          >
            <Upload className="w-4 h-4" strokeWidth={1.5} />
            <span>Import JSON / CSV</span>
          </button>
          {!hasBeenSplit && (
            <button
              type="button"
              disabled={testCases.length < 2 || isMutating}
              onClick={handleSplitCases}
              className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Scissors className="w-4 h-4" strokeWidth={1.5} />
              <span>50/50 Split</span>
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <Alert className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
          <AlertDescription className="type-small text-rose-200">{actionError}</AlertDescription>
        </Alert>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 type-small text-emerald-200">
          {actionSuccess}
        </div>
      )}

      {activeForm === 'create' && (
        <form onSubmit={handleCreateCase} className="border-t border-white/10 pt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 block md:col-span-2">
              <span className="type-label text-zinc-300 block">Case name</span>
              <input
                type="text"
                required
                value={caseName}
                onChange={(e) => setCaseName(e.target.value)}
                placeholder="e.g. Mixed units order"
                className="w-full min-h-11 md:min-h-9 bg-bg-panel border border-white/10 rounded-lg px-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="type-label text-zinc-300 block">Input text</span>
              <textarea
                required
                rows={4}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="2 kg onions and a litre of milk"
                className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="type-label text-zinc-300 block">Expected criteria</span>
              <textarea
                required
                rows={4}
                value={expectedCriteria}
                onChange={(e) => setExpectedCriteria(e.target.value)}
                placeholder="JSON listing onions (2 kg) and milk (1 L) with valid SKUs"
                className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setActiveForm('none')} className="btn-ghost">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating}
              className="btn-primary btn-interactive disabled:opacity-50"
            >
              {isMutating ? 'Saving...' : 'Save test case'}
            </button>
          </div>
        </form>
      )}

      {activeForm === 'import' && (
        <form onSubmit={handleImportSubmit} className="border-t border-white/10 pt-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="type-small text-zinc-400">
              Paste JSON array or CSV (
              <span className="font-mono text-xs text-zinc-300">name,input,criteria</span>) or upload a{' '}
              <span className="font-mono text-xs text-zinc-300">.json</span> /{' '}
              <span className="font-mono text-xs text-zinc-300">.csv</span> file.
            </p>
            <label className="btn-secondary cursor-pointer shrink-0">
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Choose file</span>
              <input
                type="file"
                accept=".json,.csv,application/json,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          <textarea
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={`[\n  { "name": "Order 1", "inputText": "2 kg onions", "expectedCriteria": "Returns onions quantity 2 kg" }\n]`}
            className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
          />

          {importPreview.error && <p className="type-small text-rose-300">{importPreview.error}</p>}
          {importPreview.items && (
            <p className="type-small text-emerald-300">
              Parsed {importPreview.items.length} valid test cases ready to import.
            </p>
          )}

          <div className="flex items-center justify-end gap-3">
            <button type="button" onClick={() => setActiveForm('none')} className="btn-ghost">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isMutating || !importPreview.items}
              className="btn-primary btn-interactive disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isMutating ? 'Importing...' : `Import ${importPreview.items?.length ?? 0} cases`}
            </button>
          </div>
        </form>
      )}

      {activeCases.length === 0 ? (
        <div className="border-t border-white/10 pt-8 pb-4 text-center space-y-3">
          <p className="type-small text-zinc-400">
            {testCases.length === 0
              ? 'No test cases yet. Add a case manually or import a JSON/CSV dataset to start evaluating.'
              : `No test cases in ${split === 'held_out' ? 'final tests' : 'dev tests'} yet.`}
          </p>
          {testCases.length === 0 && (
            <button
              type="button"
              onClick={() => setActiveForm('import')}
              className="btn-primary btn-interactive"
            >
              <Upload className="w-4 h-4" strokeWidth={1.5} />
              <span>Import test cases</span>
            </button>
          )}
        </div>
      ) : (
        <div className="border-t border-white/10 divide-y divide-white/10">
          {caseSummaries.map((caseSummary) => {
            const tc = activeCases.find((item) => item.id === caseSummary.testCaseId);
            if (!tc) return null;

            const isExpanded = Boolean(expandedCaseIds[tc.id]);
            const validCount = caseSummary.passed + caseSummary.failed;
            const isConfirmingDelete = confirmDeleteId === tc.id;

            return (
              <div key={tc.id} className="py-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedCaseIds((prev) => ({ ...prev, [tc.id]: !prev[tc.id] }))}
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
                          onClick={() => handleDeleteCase(tc.id)}
                          className="btn-danger px-2.5"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="btn-ghost px-2.5"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete test case ${tc.name}`}
                        onClick={() => setConfirmDeleteId(tc.id)}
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
          })}
        </div>
      )}
    </section>
  );
}
