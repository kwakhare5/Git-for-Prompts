'use client';

import { useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { deletePrompt } from '@/lib/actions/prompts';

const subscribe = () => () => {};

export function DeletePromptButton({ promptId }: { promptId: string }) {
  const router = useRouter();
  const [deleting, startDelete] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);

  function handleDelete() {
    if (!confirm('Delete this prompt and all of its versions? This cannot be undone.')) return;
    setError(null);
    startDelete(async () => {
      try {
        await deletePrompt({ promptId });
        router.push('/dashboard');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete prompt');
      }
    });
  }

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="type-small text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
          {error}
        </p>
      )}
      <button type="button" onClick={handleDelete} disabled={!hydrated || deleting} className="w-full btn-danger btn-interactive">
        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
        <span>{deleting ? 'Deleting…' : 'Delete prompt'}</span>
      </button>
    </div>
  );
}
