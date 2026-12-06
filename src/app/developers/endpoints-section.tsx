import React from 'react';

const card = 'rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-3';

const codeBlock =
  'overflow-x-auto rounded-lg border border-zinc-800/90 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-300';

const method = 'font-mono text-xs font-semibold text-emerald-400';

const path = 'min-w-0 break-all font-mono text-sm text-zinc-200';

export function EndpointsSection() {
  return (
    <section className="space-y-6">
      <h2 className="type-h2 text-zinc-100">3. REST API endpoints</h2>

      {/* GET /api/v1/prompts */}
      <div className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={method}>GET</span>
          <code className={path}>/api/v1/prompts?name=&lt;name&gt;</code>
        </div>
        <p className="type-body text-zinc-400">
          Resolve a prompt name to its unique ID for the authenticated key owner.
        </p>
        <pre className={codeBlock}>{`curl -H "Authorization: Bearer $GFP_API_KEY" \\
  "https://gitforprompts.vercel.app/api/v1/prompts?name=customer-support-agent"`}</pre>
      </div>

      {/* GET /api/v1/prompts/[id]/latest */}
      <div className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={method}>GET</span>
          <code className={path}>/api/v1/prompts/:id/latest</code>
        </div>
        <p className="type-body text-zinc-400">
          Retrieve the latest active version snapshot with optional runtime variable interpolation via query params (<code className="font-mono text-[0.9em] text-zinc-300">?variables[user_name]=Alice</code>).
        </p>
        <pre className={codeBlock}>{`curl -H "Authorization: Bearer $GFP_API_KEY" \\
  "https://gitforprompts.vercel.app/api/v1/prompts/pr_abc123/latest?variables[user_name]=Alice"`}</pre>
      </div>

      {/* POST /api/v1/prompts/[id]/versions */}
      <div className={card}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={method}>POST</span>
          <code className={path}>/api/v1/prompts/:id/versions</code>
        </div>
        <p className="type-body text-zinc-400">
          Push a new immutable version snapshot. Protected by advisory transactional database locks to prevent concurrent sequence collisions.
        </p>
        <pre className={codeBlock}>{`curl -X POST \\
  -H "Authorization: Bearer $GFP_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"content":"You are a billing specialist...","commitMessage":"Update refund escalation policy"}' \\
  "https://gitforprompts.vercel.app/api/v1/prompts/pr_abc123/versions"`}</pre>
      </div>
    </section>
  );
}
