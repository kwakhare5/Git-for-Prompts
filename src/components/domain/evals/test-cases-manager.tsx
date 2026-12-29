'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Scissors, Upload } from 'lucide-react';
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
import { CreateTestCaseForm, ImportTestCasesForm } from './test-case-forms';
import { TestCaseRow } from './test-case-row';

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
        <CreateTestCaseForm
          caseName={caseName}
          inputText={inputText}
          expectedCriteria={expectedCriteria}
          isMutating={isMutating}
          onCaseNameChange={setCaseName}
          onInputTextChange={setInputText}
          onExpectedCriteriaChange={setExpectedCriteria}
          onSubmit={handleCreateCase}
          onCancel={() => setActiveForm('none')}
        />
      )}

      {activeForm === 'import' && (
        <ImportTestCasesForm
          importText={importText}
          importPreview={importPreview}
          isMutating={isMutating}
          onImportTextChange={setImportText}
          onFileUpload={handleFileUpload}
          onSubmit={handleImportSubmit}
          onCancel={() => setActiveForm('none')}
        />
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

            return (
              <TestCaseRow
                key={tc.id}
                testCase={tc}
                caseSummary={caseSummary}
                isExpanded={Boolean(expandedCaseIds[tc.id])}
                isConfirmingDelete={confirmDeleteId === tc.id}
                isMutating={isMutating}
                onToggleExpand={() =>
                  setExpandedCaseIds((prev) => ({ ...prev, [tc.id]: !prev[tc.id] }))
                }
                onRequestDelete={() => setConfirmDeleteId(tc.id)}
                onConfirmDelete={() => handleDeleteCase(tc.id)}
                onCancelDelete={() => setConfirmDeleteId(null)}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
