'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { TestCaseCard } from './test-case-card';
import { createTestCase } from '@/lib/actions/tests';
import { formatVersionLabel } from '@/lib/format-version-label';
import { ChevronDown } from 'lucide-react';
import { useTestRunnerState, type TestCase, type Version } from './use-test-runner-state';

type TestRunnerProps = {
  promptId: string;
  versions: Version[];
  initialTestCases: TestCase[];
};

const addTestCaseSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  inputText: z.string().min(1, 'Input text is required'),
  expectedCriteria: z.string().min(1, 'Expected criteria is required'),
});

type AddTestCaseForm = z.infer<typeof addTestCaseSchema>;

export function TestRunner({ promptId, versions, initialTestCases }: TestRunnerProps) {
  const [showForm, setShowForm] = useState(false);
  const [isAdding, startAddTransition] = useTransition();
  const [addError, setAddError] = useState<string | null>(null);

  const {
    testCases,
    setTestCases,
    selectedVersionId,
    setSelectedVersionId,
    selectedVersion,
    isRunning,
    runError,
    statuses,
    results,
    passedCount,
    hasResults,
    progressPercent,
    handleRunTests,
  } = useTestRunnerState(initialTestCases, versions);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddTestCaseForm>({
    resolver: zodResolver(addTestCaseSchema),
  });

  function onAddSubmit(data: AddTestCaseForm) {
    startAddTransition(async () => {
      try {
        setAddError(null);
        const newCase = await createTestCase({
          promptId,
          ...data,
        });
        setTestCases((prev) => [...prev, newCase]);
        reset();
        setShowForm(false);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to add test case';
        setAddError(message);
      }
    });
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Controls bar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3">
          <label className="type-label text-zinc-400 shrink-0">Target Version:</label>
          <div className="relative">
            <select
              value={selectedVersionId}
              onChange={(e) => setSelectedVersionId(e.target.value)}
              className="cursor-pointer appearance-none rounded-xl border border-zinc-800 bg-bg-page pl-3.5 pr-8 py-2.5 min-h-11 type-small text-zinc-100 font-mono focus:outline-none focus:border-zinc-600 transition-colors [color-scheme:dark]"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id} className="bg-bg-page text-zinc-100 font-mono">
                  {formatVersionLabel(v)}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" strokeWidth={1.5} />
          </div>
        </div>

        <div className="flex items-center gap-2.5 font-mono">
          <button
            onClick={() => setShowForm((prev) => !prev)}
            className="min-h-11 px-3.5 border border-zinc-800 rounded-xl type-small text-zinc-200 hover:text-white bg-bg-panel hover:bg-zinc-700 font-semibold btn-interactive"
          >
            {showForm ? 'Cancel' : '+ Add Test Case'}
          </button>
          <button
            onClick={handleRunTests}
            disabled={isRunning || testCases.length === 0 || !selectedVersionId}
            className="min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-semibold shadow-xs btn-interactive disabled:opacity-50"
          >
            {isRunning ? 'Running Evals…' : '▶ Run All Evals'}
          </button>
        </div>
      </div>

      {/* Run error banner */}
      {runError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 type-small text-rose-300 font-mono">
          ✕ {runError}
        </div>
      )}

      {/* Score summary */}
      {hasResults && (
        <div className="rounded-2xl border border-zinc-800/90 bg-bg-card p-5 space-y-3 shadow-xl">
          <div className="flex items-center justify-between font-mono gap-3 flex-wrap">
            <div className="flex items-baseline gap-2.5">
              <span className="type-number text-2xl text-zinc-100">
                {passedCount}/{testCases.length}
              </span>
              <span className="type-label text-zinc-400">Assertions Passed</span>
              {selectedVersion && (
                <span className="font-mono type-label bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded ml-2 font-semibold">
                  v{selectedVersion.versionNumber}
                </span>
              )}
            </div>
            <span className={`type-small font-semibold ${passedCount === testCases.length ? 'text-emerald-300' : 'text-rose-400'}`}>
              {passedCount === testCases.length ? '✓ 100% Pass Rate' : `${testCases.length - passedCount} failing assertions`}
            </span>
          </div>
          <div className="w-full bg-bg-page border border-zinc-800 rounded-full h-2 overflow-hidden">
            <div className="bg-emerald-400 h-full transition-all duration-300" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      )}

      {/* Add test case form */}
      {showForm && (
        <form
          onSubmit={handleSubmit(onAddSubmit)}
          className="rounded-2xl border border-zinc-800/90 bg-bg-card p-5 space-y-4 font-mono shadow-xl"
        >
          <h3 className="type-h3 text-zinc-100">Configure New Test Assertion</h3>

          <div className="space-y-1.5">
            <label className="type-label text-zinc-300">Test Title</label>
            <input
              {...register('name')}
              placeholder='e.g. "Security & Token Refund Constraint"'
              className="w-full min-h-11 rounded-xl border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 outline-none focus:border-zinc-600"
            />
            {errors.name && (
              <p className="type-small text-rose-300">{errors.name.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="type-label text-zinc-300">User Input Text (Variables)</label>
            <textarea
              {...register('inputText')}
              placeholder="User prompt input text..."
              rows={3}
              className="w-full rounded-xl border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 outline-none focus:border-zinc-600"
            />
            {errors.inputText && (
              <p className="type-small text-rose-300">{errors.inputText.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="type-label text-zinc-300">Expected Evaluation Criteria</label>
            <textarea
              {...register('expectedCriteria')}
              placeholder='e.g. "Response must return valid JSON with status=200"'
              rows={3}
              className="w-full rounded-xl border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 outline-none focus:border-zinc-600"
            />
            {errors.expectedCriteria && (
              <p className="type-small text-rose-300">{errors.expectedCriteria.message}</p>
            )}
          </div>

          {addError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 type-small text-rose-300">
              ✕ {addError}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                reset();
              }}
              className="min-h-11 px-3 type-small text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isAdding}
              className="min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-semibold cursor-pointer transition-all"
            >
              {isAdding ? 'Adding…' : '+ Add Test Case'}
            </button>
          </div>
        </form>
      )}

      {/* Test case list */}
      {testCases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800/90 bg-bg-card py-12 px-6 text-center space-y-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 flex items-center justify-center font-mono font-semibold type-small">
            eval
          </div>
          <div className="space-y-1 max-w-sm">
            <h3 className="type-h3 text-zinc-200 font-mono">No Test Assertions Defined</h3>
            <p className="type-small text-zinc-400 leading-relaxed">
              Add example user inputs and expected criteria so Git for Prompts can automatically evaluate future prompt versions and catch regressions.
            </p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            className="min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-mono font-semibold shadow-xs btn-interactive"
          >
            + Add First Test Assertion
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {testCases.map((tc) => (
            <TestCaseCard
              key={tc.id}
              id={tc.id}
              name={tc.name}
              inputText={tc.inputText}
              expectedCriteria={tc.expectedCriteria}
              status={statuses[tc.id] ?? 'idle'}
              result={results[tc.id]}
            />
          ))}
        </div>
      )}
    </div>
  );
}
