'use client';

import { Upload } from 'lucide-react';

interface ParsedImportPreview {
  items: Array<{ name: string; inputText: string; expectedCriteria: string }> | null;
  error: string | null;
}

interface CreateTestCaseFormProps {
  caseName: string;
  inputText: string;
  expectedCriteria: string;
  isMutating: boolean;
  onCaseNameChange: (value: string) => void;
  onInputTextChange: (value: string) => void;
  onExpectedCriteriaChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export function CreateTestCaseForm({
  caseName,
  inputText,
  expectedCriteria,
  isMutating,
  onCaseNameChange,
  onInputTextChange,
  onExpectedCriteriaChange,
  onSubmit,
  onCancel,
}: CreateTestCaseFormProps) {
  return (
    <form onSubmit={onSubmit} className="border-t border-white/10 pt-5 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="space-y-1.5 block md:col-span-2">
          <span className="type-label text-zinc-300 block">Case name</span>
          <input
            type="text"
            required
            value={caseName}
            onChange={(e) => onCaseNameChange(e.target.value)}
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
            onChange={(e) => onInputTextChange(e.target.value)}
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
            onChange={(e) => onExpectedCriteriaChange(e.target.value)}
            placeholder="JSON listing onions (2 kg) and milk (1 L) with valid SKUs"
            className="w-full bg-bg-panel border border-white/10 rounded-lg p-3 type-small text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500/60"
          />
        </label>
      </div>
      <div className="flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className="btn-ghost">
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
  );
}

interface ImportTestCasesFormProps {
  importText: string;
  importPreview: ParsedImportPreview;
  isMutating: boolean;
  onImportTextChange: (value: string) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export function ImportTestCasesForm({
  importText,
  importPreview,
  isMutating,
  onImportTextChange,
  onFileUpload,
  onSubmit,
  onCancel,
}: ImportTestCasesFormProps) {
  return (
    <form onSubmit={onSubmit} className="border-t border-white/10 pt-5 space-y-4">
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
            onChange={onFileUpload}
            className="sr-only"
          />
        </label>
      </div>

      <textarea
        rows={6}
        value={importText}
        onChange={(e) => onImportTextChange(e.target.value)}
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
        <button type="button" onClick={onCancel} className="btn-ghost">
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
  );
}
