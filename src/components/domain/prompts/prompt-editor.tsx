'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  extractBundleVariables,
  promptBundleSchema,
  type PromptBundle,
  type ResponseFormat,
} from '@gfp/core';
import { createVersion } from '@/lib/actions/versions';
import { BundlePromptTab } from './bundle-editor/bundle-prompt-tab';
import { BundleModelTab } from './bundle-editor/bundle-model-tab';

type EditorTab = 'prompt' | 'model';

interface PromptEditorProps {
  promptId: string;
  initialBundle?: PromptBundle | null;
  height?: string;
}

function makeDefaultBundle(): PromptBundle {
  return {
    systemPrompt: null,
    userTemplate: '',
    modelConfig: {
      provider: 'groq',
      model: DEFAULT_GROQ_EXECUTION_MODEL,
      temperature: 0.7,
      maxTokens: 1024,
    },
    responseFormat: { type: 'text' },
  };
}

export function PromptEditor({
  promptId,
  initialBundle = null,
  height = '340px',
}: PromptEditorProps) {
  const router = useRouter();
  const [baseline] = useState<PromptBundle>(() => initialBundle ?? makeDefaultBundle());
  const [bundle, setBundle] = useState<PromptBundle>(baseline);
  const [activeTab, setActiveTab] = useState<EditorTab>('prompt');
  const [commitMessage, setCommitMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isDirty = useMemo(
    () => JSON.stringify(bundle) !== JSON.stringify(baseline),
    [bundle, baseline]
  );

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const detectedVariables = useMemo(() => extractBundleVariables(bundle), [bundle]);
  const charCount = (bundle.systemPrompt?.length ?? 0) + bundle.userTemplate.length;
  const tokenEstimate = Math.ceil(charCount / 4);

  const updateModelConfig = useCallback(
    <K extends keyof PromptBundle['modelConfig']>(
      key: K,
      value: PromptBundle['modelConfig'][K]
    ) => {
      setBundle((prev) => ({
        ...prev,
        modelConfig: { ...prev.modelConfig, [key]: value },
      }));
    },
    []
  );

  const updateResponseFormat = useCallback((type: ResponseFormat['type']) => {
    setBundle((prev) => ({
      ...prev,
      responseFormat:
        type === 'json_schema' && prev.responseFormat?.schema
          ? { type, schema: prev.responseFormat.schema }
          : { type },
    }));
  }, []);

  function handleSave() {
    setError(null);
    const normalized: PromptBundle = {
      ...bundle,
      systemPrompt: bundle.systemPrompt?.trim() ? bundle.systemPrompt : null,
    };
    const parsed = promptBundleSchema.safeParse(normalized);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'User template is required.');
      return;
    }

    startTransition(async () => {
      try {
        await createVersion({
          promptId,
          bundle: parsed.data,
          commitMessage: commitMessage.trim() || undefined,
        });
        router.push(`/dashboard/prompts/${promptId}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save version');
      }
    });
  }

  const tabMinHeight = `${parseInt(height, 10) * 2}px`;

  return (
    <div className="flex flex-col gap-3 font-sans">
      <div className="panel overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center justify-between bg-bg-panel border-b border-white/10 px-4 py-2.5 gap-3 type-label">
          <div className="flex items-center gap-1.5">
            {([
              { id: 'prompt', label: 'Prompt' },
              { id: 'model', label: 'Model & Format' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                id={`bundle-editor-tab-${tab.id}`}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-11 px-3 rounded-lg font-semibold tab-interactive border ${
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground border-blue-400/35'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-bg-card border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
            {isDirty && (
              <span className="ml-2 type-label text-amber-300">Unsaved changes</span>
            )}
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <input
              id="commit-message"
              type="text"
              placeholder='Commit message (e.g. "Lowered temperature to 0.2")'
              value={commitMessage}
              onChange={(e) => setCommitMessage(e.target.value)}
              maxLength={500}
              className="flex-1 sm:w-64 min-h-11 type-small bg-bg-card border border-white/10 rounded-lg px-3 text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
            <button
              id="save-version-btn"
              type="button"
              onClick={handleSave}
              disabled={isPending || !bundle.userTemplate.trim()}
              className="btn-primary btn-interactive disabled:opacity-50"
            >
              {isPending ? 'Saving…' : 'Save Version'}
            </button>
            <Link
              href={`/dashboard/prompts/${promptId}`}
              aria-disabled={isPending || undefined}
              tabIndex={isPending ? -1 : undefined}
              className={`btn-ghost tab-interactive${isPending ? ' pointer-events-none opacity-50' : ''}`}
            >
              Cancel
            </Link>
          </div>
        </div>

        {activeTab === 'prompt' ? (
          <BundlePromptTab bundle={bundle} onChange={setBundle} height={height} />
        ) : (
          <BundleModelTab
            bundle={bundle}
            onUpdateModelConfig={updateModelConfig}
            onUpdateResponseFormat={updateResponseFormat}
            minHeight={tabMinHeight}
          />
        )}
      </div>

      <div className="flex flex-col gap-1.5 px-1">
        <div className="flex items-center justify-between type-label text-zinc-400">
          <span className="type-number">
            {charCount.toLocaleString()} chars · ~{tokenEstimate.toLocaleString()} tokens
          </span>
          {error && (
            <p role="alert" className="type-small text-rose-300">
              {error}
            </p>
          )}
        </div>

        {detectedVariables.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-zinc-400 type-label">Detected variables:</span>
            {detectedVariables.map((v) => (
              <span
                key={v}
                className="type-label bg-bg-panel text-zinc-200 border border-white/10 px-2 py-0.5 rounded-md font-mono text-xs"
              >
                {'{{'}
                {v}
                {'}}'}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
