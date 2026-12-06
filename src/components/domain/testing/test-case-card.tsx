'use client';

import { useState, useTransition } from 'react';
import { DeleteConfirmButton } from '@/components/domain/shared/delete-confirm-button';
import { deleteTestCase } from '@/lib/actions/tests';

type TestResult = {
  passed: boolean;
  actualOutput: string;
  reason?: string;
};

type TestCaseCardProps = {
  id: string;
  name: string;
  inputText: string;
  expectedCriteria: string;
  status: 'idle' | 'running' | 'pass' | 'fail' | 'ai-error';
  result?: TestResult;
};

export function TestCaseCard({
  id,
  name,
  inputText,
  expectedCriteria,
  status,
  result,
}: TestCaseCardProps) {
  const [isOutputOpen, setIsOutputOpen] = useState(false);
  const [isDeleting, startDeleteTransition] = useTransition();

  function handleDelete() {
    startDeleteTransition(async () => {
      await deleteTestCase({ testCaseId: id });
    });
  }

  return (
    <div className={`relative panel p-5 font-sans transition-colors hover:border-zinc-700 ${isDeleting ? 'opacity-50 pointer-events-none' : ''}`}>
      {/* Header row: name + status badge + delete */}
      <div className="flex items-center justify-between gap-3 mb-3.5 font-sans">
        <div className="flex items-center gap-2.5 min-w-0">
          <h3 className="type-h3 text-zinc-100 truncate">{name}</h3>
          {status === 'running' && (
            <span className="bg-blue-500/10 text-blue-300 border border-blue-500/20 type-label px-2 py-0.5 rounded-md shrink-0">
              Running
            </span>
          )}
          {status === 'pass' && (
            <span className="bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 type-label px-2 py-0.5 rounded-md shrink-0">
              Pass
            </span>
          )}
          {status === 'fail' && (
            <span className="bg-rose-500/10 text-rose-300 border border-rose-500/20 type-label px-2 py-0.5 rounded-md shrink-0">
              Fail
            </span>
          )}
          {status === 'ai-error' && (
            <span className="bg-amber-500/10 text-amber-300 border border-amber-500/20 type-label px-2 py-0.5 rounded-md shrink-0" title="AI Error / Not Persisted">
              AI error
            </span>
          )}
        </div>

        <div className="shrink-0">
          <DeleteConfirmButton
            onDelete={handleDelete}
            ariaLabel={`Delete test case ${name}`}
            isPending={isDeleting}
          />
        </div>
      </div>

      {/* Input + criteria preview */}
      <div className="divide-y divide-zinc-800/60 border-y border-zinc-800/60 mb-3">
        <div className="py-3">
          <span className="type-label text-zinc-500 block mb-1">Input Variables</span>
          <p className="type-small text-zinc-200 line-clamp-2 leading-relaxed">{inputText}</p>
        </div>
        <div className="py-3">
          <span className="type-label text-zinc-500 block mb-1">Assertion Criteria</span>
          <p className="type-small text-zinc-300 line-clamp-2 leading-relaxed">{expectedCriteria}</p>
        </div>
      </div>

      {/* Expandable output */}
      {result && (
        <div className="mt-3 pt-1 border-t border-zinc-800/60">
          <button
            onClick={() => setIsOutputOpen(!isOutputOpen)}
            className="w-full min-h-11 flex items-center justify-between text-zinc-400 hover:text-zinc-100 tab-interactive type-label"
          >
            <span>{isOutputOpen ? 'Hide actual AI output' : 'Show actual AI output'}</span>
            <span>{isOutputOpen ? '▲' : '▼'}</span>
          </button>
          {isOutputOpen && (
            <div className="mt-2 space-y-3">
              {result.reason && (
                <div>
                  <span className="type-label text-zinc-500">Evaluation Reason</span>
                  <p className="type-small mt-1 text-zinc-300 leading-relaxed">{result.reason}</p>
                </div>
              )}
              <div className="max-h-64 overflow-y-auto">
                <span className="type-label text-blue-300">Generated AI Response</span>
                <pre className="type-small font-sans mt-1 whitespace-pre-wrap break-words text-zinc-200 leading-relaxed">
                  {result.actualOutput}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
