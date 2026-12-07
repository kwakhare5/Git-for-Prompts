'use client';

import { useState, useMemo, useCallback } from 'react';
import { validateBundle, extractBundleVariables, DEFAULT_GROQ_EXECUTION_MODEL } from '@gfp/core';
import type { PromptBundle } from '@gfp/core';
import { BundlePromptTab } from './bundle-editor/bundle-prompt-tab';
import { BundleModelTab } from './bundle-editor/bundle-model-tab';
import { BundleVariablesTab } from './bundle-editor/bundle-variables-tab';

type Tab = 'prompt' | 'model' | 'variables';

export interface BundleEditorProps {
  initialBundle: PromptBundle | null;
  onChange?: (next: PromptBundle) => void;
  onSave: (bundle: PromptBundle, commitMessage: string) => void;
  onCancel: () => void;
  isPending?: boolean;
  height?: string;
}

function makeDefault(): PromptBundle {
  return {
    systemPrompt: '',
    userTemplate: '',
    modelConfig: {
      provider: 'groq',
      model: DEFAULT_GROQ_EXECUTION_MODEL,
      temperature: 0.7,
      maxTokens: 1024,
    },
    tools: [],
    responseFormat: { type: 'text' },
  };
}

export function BundleEditor({
  initialBundle,
  onChange,
  onSave,
  onCancel,
  isPending = false,
  height = '340px',
}: BundleEditorProps) {
  const [activeTab, setActiveTab] = useState<Tab>('prompt');
  const [bundle, setBundle] = useState<PromptBundle>(() => initialBundle ?? makeDefault());
  const [commitMessage, setCommitMessage] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const detectedVariables = useMemo(() => extractBundleVariables(bundle), [bundle]);

  const updateBundle = useCallback(
    (updater: (prev: PromptBundle) => PromptBundle) => {
      setBundle((prev) => {
        const next = updater(prev);
        onChange?.(next);
        return next;
      });
    },
    [onChange]
  );

  const updateModelConfig = useCallback(
    <K extends keyof PromptBundle['modelConfig']>(
      key: K,
      value: PromptBundle['modelConfig'][K]
    ) => {
      updateBundle((prev) => ({
        ...prev,
        modelConfig: { ...prev.modelConfig, [key]: value },
      }));
    },
    [updateBundle]
  );

  function handleSave() {
    setValidationError(null);
    try {
      const validated = validateBundle(bundle);
      onSave(validated, commitMessage.trim());
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Invalid bundle');
    }
  }

  const tabMinHeight = parseInt(height, 10) * 2 + 'px';

  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="panel overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center justify-between bg-bg-panel border-b border-white/10 px-4 py-2.5 gap-3 type-label">
          <div className="flex items-center gap-1.5">
            {(['prompt', 'model', 'variables'] as Tab[]).map((tab) => (
              <button
                key={tab}
                id={`bundle-editor-tab-${tab}`}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`min-h-11 px-3 capitalize rounded-lg font-semibold tab-interactive border ${
                  activeTab === tab
                    ? 'bg-primary text-primary-foreground border-blue-400/35'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-card border-transparent'
                }`}
              >
                {tab}
                {tab === 'variables' && detectedVariables.length > 0 && (
                  <span className="ml-1.5 type-number text-xs bg-white/15 text-zinc-100 border border-white/20 px-1.5 py-0.5 rounded-md">
                    {detectedVariables.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <input
              id="bundle-editor-commit-message"
              type="text"
              placeholder='Commit message (e.g. "Lowered temperature to 0.2")'
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              maxLength={500}
              className="flex-1 sm:w-64 min-h-11 type-small bg-bg-card border border-white/10 rounded-lg px-3 text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
            <button
              id="bundle-editor-save-btn"
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className="btn-primary btn-interactive disabled:opacity-50"
            >
              {isPending ? 'Saving…' : 'Save Version'}
            </button>
            <button
              type="button"
              onClick={onCancel}
              disabled={isPending}
              className="btn-ghost tab-interactive"
            >
              Cancel
            </button>
          </div>
        </div>

        {activeTab === 'prompt' && (
          <BundlePromptTab bundle={bundle} onChange={updateBundle} height={height} />
        )}
        {activeTab === 'model' && (
          <BundleModelTab bundle={bundle} onUpdateModelConfig={updateModelConfig} minHeight={tabMinHeight} />
        )}
        {activeTab === 'variables' && (
          <BundleVariablesTab detectedVariables={detectedVariables} minHeight={tabMinHeight} />
        )}
      </div>

      {validationError && (
        <p role="alert" className="type-small text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
          {validationError}
        </p>
      )}
    </div>
  );
}
