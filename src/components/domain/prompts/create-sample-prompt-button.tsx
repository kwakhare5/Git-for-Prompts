'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createSamplePrompt } from '@/lib/actions/sample';
import { Zap } from 'lucide-react';

export function CreateSamplePromptButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleCreateSample() {
    setError(null);
    startTransition(async () => {
      try {
        const prompt = await createSamplePrompt();
        router.push(`/dashboard/prompts/${prompt.id}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create sample prompt. Please try again.');
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2 shrink-0">
      <button
        onClick={handleCreateSample}
        disabled={isPending}
        className="inline-flex items-center justify-center gap-2 min-h-11 px-5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 rounded-lg type-small font-semibold btn-interactive shrink-0 disabled:opacity-50"
      >
        <Zap className="w-4 h-4 text-blue-300" strokeWidth={1.5} />
        <span>{isPending ? 'Initializing Sample Bundle…' : 'Initialize Starter Bundle'}</span>
      </button>
      {error && (
        <p role="alert" className="type-small text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
