import Link from 'next/link';

export const dynamic = 'force-static';

export default function Home() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-bg-page text-zinc-100 flex items-center">
      <div className="section-shell py-16 sm:py-24">
        <div className="max-w-2xl space-y-6">
          <p className="type-label text-zinc-400">
            Git for Prompts v2 · Honest Evals &amp; Regression Bisecting
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-normal tracking-tight text-zinc-100">
            Proof over guesswork for your AI prompts.
          </h1>
          <p className="type-body text-zinc-400 leading-relaxed">
            Version prompts, run repeat evaluations without hiding judge errors, check AI judge agreement against human labels, and bisect the exact edit that broke quality.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href="/dashboard" className="btn-primary min-h-11 inline-flex items-center">
              Open dashboard
            </Link>
            <code className="bg-bg-card border border-zinc-800 rounded-lg px-3.5 py-2.5 font-mono text-xs text-zinc-300">
              npx gitforprompts init
            </code>
          </div>
        </div>
      </div>
    </main>
  );
}
