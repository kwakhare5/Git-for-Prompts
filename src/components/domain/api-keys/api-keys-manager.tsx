'use client';

import { useState, useSyncExternalStore, useTransition } from 'react';
import { RelativeTime } from '@/components/layout/relative-time';
import { generateApiKey, deleteApiKey } from '@/lib/actions/api-keys';
import { Check, X, Copy } from 'lucide-react';

const emptySubscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getSSROrigin = () => '';

interface ApiKeyRow {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  createdAt: string;
}

interface Props {
  initialKeys: ApiKeyRow[];
}

export function ApiKeysManager({ initialKeys }: Props) {
  const [keys, setKeys] = useState<ApiKeyRow[]>(initialKeys);
  const [name, setName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const origin = useSyncExternalStore(emptySubscribe, getOrigin, getSSROrigin);

  function handleGenerate() {
    if (!name.trim()) return;
    setError(null);

    startTransition(async () => {
      try {
        const result = await generateApiKey({ name: name.trim() });
        setNewKey(result.plainKey);
        setName('');
        setKeys((prev) => [
          ...prev,
          {
            id: result.id,
            name: result.name,
            keyPrefix: 'gfp_live_',
            lastUsedAt: null,
            createdAt: result.createdAt,
          },
        ]);
      } catch {
        setError('Failed to generate key. Please try again.');
      }
    });
  }

  function handleCopy() {
    if (!newKey) return;
    navigator.clipboard.writeText(newKey).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function dismissNewKey() {
    setNewKey(null);
    setCopied(false);
  }

  function handleRevoke(id: string) {
    if (confirmRevokeId !== id) {
      setConfirmRevokeId(id);
      return;
    }
    setConfirmRevokeId(null);
    setDeletingId(id);
    startTransition(async () => {
      try {
        await deleteApiKey({ id });
        setKeys((prev) => prev.filter((k) => k.id !== id));
      } catch {
        setError('Failed to delete key. Please try again.');
      } finally {
        setDeletingId(null);
      }
    });
  }

  return (
    <div className="space-y-6 font-sans">
      {newKey && (
        <div className="rounded-2xl border border-emerald-500/30 bg-bg-card p-5 space-y-3 shadow-xl">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="type-label text-emerald-300 flex items-center gap-2">
                <span>API Key Generated — Copy Now</span>
              </p>
              <p className="mt-0.5 type-small text-zinc-400">
                This key is shown only once. We store only its SHA-256 lookup hash.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissNewKey}
              className="text-zinc-500 hover:text-white transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-zinc-800/60"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl border border-zinc-800 bg-bg-page px-3 py-2.5 font-mono type-small text-zinc-200 break-all select-all">
              {newKey}
            </code>
            <button
              id="copy-api-key-btn"
              onClick={handleCopy}
              className="px-3.5 border border-zinc-800 rounded-xl type-small font-mono font-semibold bg-bg-panel hover:bg-bg-card hover:border-zinc-700 text-zinc-200 flex items-center gap-1.5 btn-interactive min-h-11"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300 icon-pop" strokeWidth={1.5} /> : <Copy className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />}
              {copied ? 'Copied' : 'Copy Key'}
            </button>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-bg-page p-3 font-mono">
            <p className="type-label text-zinc-500 mb-1 uppercase">Example Bearer Header Usage</p>
            <code className="font-mono type-small text-zinc-300 break-all leading-relaxed">
              {`curl -H "Authorization: Bearer ${newKey}" \\\n  ${origin}/api/v1/prompts/YOUR_PROMPT_ID/latest`}
            </code>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 type-small text-rose-300 font-mono">
          {error}
        </div>
      )}

      {/* Generate Key Card */}
      <div className="rounded-2xl border border-zinc-800/90 bg-bg-card p-5 space-y-4 shadow-xl">
        <div>
          <h2 className="type-h3 text-zinc-100">Generate New API Key</h2>
          <p className="type-small text-zinc-400 mt-0.5">
            Assign a label to track where this Bearer token is deployed (CLI, staging, or production service).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="api-key-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
            placeholder="e.g. CLI Production Worker..."
            maxLength={255}
            className="flex-1 min-h-11 rounded-xl border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600 font-mono"
          />
          <button
            id="generate-api-key-btn"
            onClick={handleGenerate}
            disabled={isPending || !name.trim()}
            className="min-h-11 px-4 bg-zinc-100 hover:bg-white text-zinc-950 rounded-xl type-small font-semibold shadow-xs btn-interactive disabled:opacity-50"
          >
            {isPending ? 'Generating…' : '+ Generate Key'}
          </button>
        </div>
      </div>

      {/* Active Keys List */}
      <div className="space-y-3 font-sans">
        <div className="flex items-center justify-between">
          <h2 className="type-label text-zinc-400 uppercase">Active API Credentials</h2>
          {keys.length > 0 && (
            <span className="rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20 px-2.5 py-0.5 type-label font-semibold">
              {keys.length} Active
            </span>
          )}
        </div>

        {keys.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800/90 py-10 text-center text-zinc-500 bg-bg-card">
            <p className="type-small font-mono">No API keys created yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/60 rounded-2xl border border-zinc-800/90 bg-bg-card overflow-hidden shadow-xl">
            {keys.map((key) => (
              <div key={key.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-semibold text-zinc-100 font-mono type-small">{key.name}</span>
                    <code className="rounded bg-bg-page border border-zinc-800 px-2 py-0.5 font-mono type-label text-zinc-400">
                      {key.keyPrefix}••••••••
                    </code>
                  </div>
                  <div className="mt-1 flex items-center gap-3 type-label text-zinc-400">
                    <span>Created <RelativeTime date={key.createdAt} /></span>
                    <span>·</span>
                    <span>{key.lastUsedAt ? <>Last used <RelativeTime date={key.lastUsedAt} /></> : 'Never used'}</span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2 font-mono">
                  {confirmRevokeId === key.id ? (
                    <>
                      <span className="type-small text-rose-300 font-semibold">Revoke?</span>
                      <button
                        onClick={() => handleRevoke(key.id)}
                        disabled={isPending}
                        className="min-h-11 px-3 bg-rose-500 hover:bg-rose-400 text-white rounded-lg type-small font-semibold transition-colors cursor-pointer"
                      >
                        {deletingId === key.id ? 'Revoking…' : 'Confirm'}
                      </button>
                      <button
                        onClick={() => setConfirmRevokeId(null)}
                        disabled={isPending}
                        className="min-h-11 px-2.5 type-small text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleRevoke(key.id)}
                      disabled={deletingId === key.id || isPending}
                      aria-label={`Revoke key "${key.name}"`}
                      className="min-h-11 px-3 border border-rose-500/30 hover:border-rose-500/60 rounded-lg type-small text-rose-400 hover:text-rose-300 bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
