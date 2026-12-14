'use client';

import { useState } from 'react';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  DEFAULT_OPENROUTER_EXECUTION_MODEL,
  type PromptBundle,
  type ResponseFormat,
} from '@gfp/core';
import { ChevronDown } from 'lucide-react';

const PROVIDERS = [
  { value: 'groq', label: 'Groq' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'ollama', label: 'Ollama (local)' },
] as const;

const DEFAULT_MODELS: Record<string, string[]> = {
  groq: [DEFAULT_GROQ_EXECUTION_MODEL, 'llama-3.1-8b-instant', 'qwen/qwen3-32b'],
  openrouter: [DEFAULT_OPENROUTER_EXECUTION_MODEL, 'meta-llama/llama-3.3-70b-instruct:free'],
  ollama: ['llama3.2', 'mistral', 'qwen2.5'],
};

interface BundleModelTabProps {
  bundle: PromptBundle;
  onUpdateModelConfig: <K extends keyof PromptBundle['modelConfig']>(
    key: K,
    value: PromptBundle['modelConfig'][K]
  ) => void;
  onUpdateResponseFormat: (type: ResponseFormat['type']) => void;
  minHeight?: string;
}

export function BundleModelTab({
  bundle,
  onUpdateModelConfig,
  onUpdateResponseFormat,
  minHeight = '680px',
}: BundleModelTabProps) {
  const currentModels = DEFAULT_MODELS[bundle.modelConfig.provider] ?? [];
  const responseFormatType = bundle.responseFormat?.type ?? 'text';

  const externalMaxTokens = bundle.modelConfig.maxTokens ?? 1024;
  const [prevMaxTokens, setPrevMaxTokens] = useState(externalMaxTokens);
  const [maxTokensInput, setMaxTokensInput] = useState(() => String(externalMaxTokens));

  if (externalMaxTokens !== prevMaxTokens) {
    setPrevMaxTokens(externalMaxTokens);
    setMaxTokensInput(String(externalMaxTokens));
  }

  return (
    <div className="p-6 flex flex-col gap-6 font-sans bg-bg-card" style={{ minHeight }}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-xl">
        <div className="flex flex-col gap-1.5 font-sans">
          <label htmlFor="bundle-provider" className="type-label text-zinc-300">
            Provider
          </label>
          <div className="relative">
            <select
              id="bundle-provider"
              value={bundle.modelConfig.provider}
              onChange={(e) => {
                const provider = e.target.value;
                onUpdateModelConfig('provider', provider);
                const models = DEFAULT_MODELS[provider] ?? [];
                if (models.length > 0) onUpdateModelConfig('model', models[0]);
              }}
              className="w-full appearance-none border border-white/10 rounded-lg pl-3.5 pr-8 py-2.5 min-h-11 type-small text-zinc-100 bg-bg-panel outline-none focus:border-blue-500/60 cursor-pointer transition-colors [color-scheme:dark]"
            >
              {PROVIDERS.map((p) => (
                <option key={p.value} value={p.value} className="bg-bg-panel text-zinc-100">
                  {p.label}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" strokeWidth={1.5} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 font-sans">
          <label htmlFor="bundle-model" className="type-label text-zinc-300">
            Model name
          </label>
          <input
            id="bundle-model"
            type="text"
            value={bundle.modelConfig.model}
            onChange={(e) => onUpdateModelConfig('model', e.target.value)}
            list="bundle-model-suggestions"
            placeholder={DEFAULT_GROQ_EXECUTION_MODEL}
            className="border border-white/10 rounded-lg px-3.5 py-2.5 min-h-11 type-small text-zinc-100 bg-bg-panel outline-none focus:border-blue-500/60"
          />
          <datalist id="bundle-model-suggestions">
            {currentModels.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>

        <div className="flex flex-col gap-2 font-sans">
          <label htmlFor="bundle-temperature" className="type-label text-zinc-300 flex items-center justify-between">
            <span>Temperature</span>
            <span className="text-zinc-200 type-number">{bundle.modelConfig.temperature ?? 0.7}</span>
          </label>
          <input
            id="bundle-temperature"
            type="range"
            min="0"
            max="2"
            step="0.05"
            value={bundle.modelConfig.temperature ?? 0.7}
            onChange={(e) => onUpdateModelConfig('temperature', parseFloat(e.target.value))}
            className="w-full min-h-11 accent-blue-500 bg-bg-panel cursor-pointer"
          />
          <div className="flex justify-between type-label text-zinc-500">
            <span>0 deterministic</span>
            <span>2 creative</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 font-sans">
          <label htmlFor="bundle-max-tokens" className="type-label text-zinc-300">
            Max output tokens
          </label>
          <input
            id="bundle-max-tokens"
            type="number"
            min="1"
            max="128000"
            step="256"
            value={maxTokensInput}
            onChange={(e) => {
              const nextRaw = e.target.value;
              setMaxTokensInput(nextRaw);
              const trimmed = nextRaw.trim();
              if (!trimmed) return;
              const parsed = Number.parseInt(trimmed, 10);
              if (Number.isFinite(parsed)) {
                const clamped = Math.max(1, Math.min(128000, parsed));
                onUpdateModelConfig('maxTokens', clamped);
              }
            }}
            onBlur={() => {
              const trimmed = maxTokensInput.trim();
              if (!trimmed) {
                setMaxTokensInput('1024');
                setPrevMaxTokens(1024);
                onUpdateModelConfig('maxTokens', 1024);
                return;
              }
              const parsed = Number.parseInt(trimmed, 10);
              const next = Number.isFinite(parsed)
                ? Math.max(1, Math.min(128000, parsed))
                : 1024;
              setMaxTokensInput(String(next));
              setPrevMaxTokens(next);
              onUpdateModelConfig('maxTokens', next);
            }}
            className="border border-white/10 rounded-lg px-3.5 py-2.5 min-h-11 type-small text-zinc-100 bg-bg-panel outline-none focus:border-blue-500/60"
          />
        </div>

        <div className="flex flex-col gap-1.5 font-sans">
          <label htmlFor="bundle-response-format" className="type-label text-zinc-300">
            Response format
          </label>
          <div className="relative">
            <select
              id="bundle-response-format"
              value={responseFormatType}
              onChange={(e) => onUpdateResponseFormat(e.target.value as ResponseFormat['type'])}
              className="w-full appearance-none border border-white/10 rounded-lg pl-3.5 pr-8 py-2.5 min-h-11 type-small text-zinc-100 bg-bg-panel outline-none focus:border-blue-500/60 cursor-pointer transition-colors [color-scheme:dark]"
            >
              <option value="text" className="bg-bg-panel text-zinc-100">
                Plain text (text)
              </option>
              <option value="json_object" className="bg-bg-panel text-zinc-100">
                JSON object (json_object)
              </option>
              {responseFormatType === 'json_schema' && (
                <option value="json_schema" className="bg-bg-panel text-zinc-100">
                  JSON schema (json_schema)
                </option>
              )}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" strokeWidth={1.5} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 font-sans">
          <label htmlFor="bundle-top-p" className="type-label text-zinc-300">
            Top P <span className="text-zinc-500 font-normal">(optional)</span>
          </label>
          <input
            id="bundle-top-p"
            type="number"
            min="0"
            max="1"
            step="0.05"
            placeholder="Provider default"
            value={bundle.modelConfig.topP ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                onUpdateModelConfig('topP', undefined);
                return;
              }
              const parsed = parseFloat(raw);
              if (Number.isFinite(parsed)) {
                onUpdateModelConfig('topP', Math.max(0, Math.min(1, parsed)));
              }
            }}
            className="border border-white/10 rounded-lg px-3.5 py-2.5 min-h-11 type-small text-zinc-100 bg-bg-panel placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
          />
        </div>
      </div>

      <div className="pt-4 border-t border-white/10 type-small text-zinc-300 max-w-xl flex items-center gap-3 flex-wrap">
        <span className="text-zinc-400">Target:</span>
        <span className="font-mono text-xs text-zinc-100">
          {bundle.modelConfig.provider}/{bundle.modelConfig.model}
        </span>
        <span className="text-zinc-400 type-number">temp={bundle.modelConfig.temperature ?? 0.7}</span>
        <span className="text-zinc-400 type-number">max_tokens={bundle.modelConfig.maxTokens ?? 1024}</span>
        {bundle.modelConfig.topP !== undefined && (
          <span className="text-zinc-400 type-number">top_p={bundle.modelConfig.topP}</span>
        )}
        <span className="font-mono text-xs text-blue-300">format={responseFormatType}</span>
      </div>
    </div>
  );
}
