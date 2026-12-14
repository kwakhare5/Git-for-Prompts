'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { DEFAULT_GROQ_EXECUTION_MODEL } from '@gfp/core';
import { createPromptSchema } from '@/lib/validations';
import { createPrompt } from '@/lib/actions/prompts';

export function CreatePromptForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; description?: string }>({});
  const [rootError, setRootError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setRootError(null);

    const parsed = createPromptSchema.safeParse({
      name,
      description: description.trim() ? description : undefined,
    });

    if (!parsed.success) {
      const nextErrors: { name?: string; description?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'name' && !nextErrors.name) nextErrors.name = issue.message;
        if (key === 'description' && !nextErrors.description) nextErrors.description = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    startTransition(async () => {
      try {
        const prompt = await createPrompt(parsed.data);
        router.push(`/dashboard/prompts/${prompt.id}`);
      } catch (err) {
        setRootError(
          err instanceof Error ? err.message : 'Failed to create prompt. Please try again.'
        );
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 font-sans">
      <div className="space-y-1.5">
        <label htmlFor="name" className="type-label block text-zinc-200">
          Prompt name <span className="text-rose-400">*</span>
        </label>
        <input
          id="name"
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. grocer-order-parser"
          autoComplete="off"
          autoFocus
          className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 py-2 type-small text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
        />
        {fieldErrors.name && (
          <p className="type-small text-rose-300">{fieldErrors.name}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="description" className="type-label block text-zinc-200">
          Description
          <span className="ml-1.5 type-label text-zinc-500 font-normal">(optional)</span>
        </label>
        <textarea
          id="description"
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this prompt do?"
          autoComplete="off"
          rows={3}
          className="w-full min-h-11 rounded-lg border border-white/10 bg-bg-panel px-3 py-2 type-small text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
        />
        {fieldErrors.description && (
          <p className="type-small text-rose-300">{fieldErrors.description}</p>
        )}
      </div>

      <div className="flex items-center justify-between type-small text-zinc-300 pt-3 border-t border-white/10">
        <span>Default model:</span>
        <span className="font-semibold bg-emerald-500/10 text-emerald-300 px-2.5 py-0.5 rounded-md border border-emerald-500/20">
          groq/{DEFAULT_GROQ_EXECUTION_MODEL}
        </span>
      </div>

      {rootError && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 type-small text-rose-300">
          {rootError}
        </p>
      )}

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="btn-primary btn-interactive disabled:opacity-50"
        >
          {isPending ? 'Creating…' : 'Create prompt'}
        </button>
        <Link href="/dashboard" className="btn-ghost tab-interactive">
          Cancel
        </Link>
      </div>
    </form>
  );
}
