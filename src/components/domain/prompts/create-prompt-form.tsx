'use client';

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import Link from "next/link";
import { createPromptSchema, type CreatePromptInput } from "@/lib/validations";
import { createPrompt } from "@/lib/actions/prompts";
import { DEFAULT_GROQ_EXECUTION_MODEL } from "@gfp/core";

export function CreatePromptForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<CreatePromptInput>({
    resolver: zodResolver(createPromptSchema),
  });

  function onSubmit(data: CreatePromptInput) {
    startTransition(async () => {
      try {
        const prompt = await createPrompt(data);
        router.push(`/dashboard/prompts/${prompt.id}`);
      } catch {
        setError("root", { message: "Failed to create prompt. Please try again." });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 font-sans">
      {/* Name */}
      <div className="space-y-1.5">
        <label htmlFor="name" className="type-label block text-zinc-200">
          Repository Name <span className="text-rose-400">*</span>
        </label>
        <input
          id="name"
          {...register("name")}
          placeholder="e.g. Customer Support AI Agent..."
          autoComplete="off"
          autoFocus
          className="w-full min-h-11 rounded-lg border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-600"
        />
        {errors.name && (
          <p className="type-small text-rose-300">{errors.name.message}</p>
        )}
      </div>

      {/* Description */}
      <div className="space-y-1.5">
        <label htmlFor="description" className="type-label block text-zinc-200">
          Description
          <span className="ml-1.5 type-label text-zinc-500 font-normal">(optional)</span>
        </label>
        <textarea
          id="description"
          {...register("description")}
          placeholder="Purpose and business context of this prompt bundle..."
          autoComplete="off"
          rows={3}
          className="w-full min-h-11 rounded-lg border border-zinc-800 bg-bg-page px-3.5 py-2.5 type-small text-zinc-100 placeholder:text-zinc-600 outline-none focus:border-zinc-600"
        />
        {errors.description && (
          <p className="type-small text-rose-300">{errors.description.message}</p>
        )}
      </div>

      {/* Engine Default */}
      <div className="flex items-center justify-between type-small text-zinc-300 pt-3 border-t border-zinc-800/60">
        <span>Initial Engine Preset:</span>
        <span className="font-semibold bg-emerald-500/10 text-emerald-300 px-2.5 py-0.5 rounded-md border border-emerald-500/20">
          groq/{DEFAULT_GROQ_EXECUTION_MODEL}
        </span>
      </div>

      {/* Root error */}
      {errors.root && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 type-small text-rose-300">
          {errors.root.message}
        </p>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={isPending}
          className="btn-primary btn-interactive disabled:opacity-50"
        >
          {isPending ? "Creating Repository…" : "+ Initialize Prompt Repository"}
        </button>
        <Link
          href="/dashboard"
          className="btn-ghost tab-interactive"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
