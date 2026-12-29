import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CreatePromptForm } from "@/components/domain/prompts/create-prompt-form";

export const dynamic = 'force-dynamic';
export const metadata = { title: "Create prompt" };

export default function NewPromptPage() {
  return (
    <div className="space-y-5 font-sans">
      <div className="flex items-center justify-between border-b border-white/10 pb-4 gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            className="type-label text-zinc-400 hover:text-zinc-100 transition-colors shrink-0 inline-flex items-center gap-1.5 min-h-11 md:min-h-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Back to prompts</span>
          </Link>
          <div className="h-4 w-px bg-zinc-800 shrink-0" aria-hidden="true" />
          <h1 className="type-page-title text-zinc-100 flex items-center gap-2.5">
            <span>Create prompt</span>
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="panel p-4 md:p-5">
          <CreatePromptForm />
        </div>

        <aside className="space-y-4 panel p-4 md:p-5">
          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">What each version saves</h2>
            <p className="type-small text-zinc-400 font-sans leading-relaxed">
              Every saved snapshot keeps together:
            </p>
            <ul className="list-disc pl-4 text-zinc-300 space-y-1 type-small font-sans">
              <li>System and user prompt text</li>
              <li>Model settings (provider, model, temperature, max tokens, response format)</li>
              <li>Template placeholders (<code className="font-mono text-xs text-zinc-200">{'{{name}}'}</code>)</li>
              <li>Test cases and repeat-run scores</li>
            </ul>
          </div>

          <hr className="border-white/10" />

          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">Local CLI workflow</h2>
            <p className="type-small text-zinc-400 font-sans leading-relaxed">
              Initialize a local SQLite workspace and save prompt snapshots in your terminal:
            </p>
            <pre className="bg-bg-panel p-3 border border-white/10 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`$ gitforprompts init\n$ gitforprompts add my-prompt "..."`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
