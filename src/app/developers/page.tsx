import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell } from '@/components/website/PageShell';
import { EndpointsSection } from './endpoints-section';

export const metadata: Metadata = {
  title: 'Developer Portal & API Reference | Git for Prompts',
  description:
    'Complete developer documentation for Git for Prompts: CLI commands, REST API v1 endpoints, RFC rate limiting, 90-day deprecation policy, and Model Context Protocol (MCP) server configuration.',
  alternates: {
    canonical: 'https://gitforprompts.vercel.app/developers',
  },
};

export const dynamic = 'force-static';

const codeBlock =
  'overflow-x-auto rounded-lg border border-zinc-800/90 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-300';

const card = 'rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-2';

const inlineCode = 'font-mono text-[0.9em] text-zinc-300';

export default function DevelopersPage() {
  return (
    <PageShell>
      <header className="space-y-5">
        <h1 className="type-h1 text-zinc-100">Developer reference</h1>
        <p className="type-lead text-zinc-400 max-w-3xl">
          Use the CLI, REST API v1, and Model Context Protocol (MCP) server to manage prompt versions, diffs, and evaluations from your terminal, CI pipeline, or AI agent runtime.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/openapi.json"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            OpenAPI 3.1.0 spec
          </Link>
          <Link
            href="/.well-known/mcp.json"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            MCP manifest (JSON)
          </Link>
          <Link
            href="/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary"
          >
            llms.txt for agents
          </Link>
        </div>
      </header>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">1. Command line interface (CLI)</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          The official CLI keeps prompt history in a local SQLite database in your repository (<code className={inlineCode}>.gitforprompts/</code>), calls your configured provider for evaluations, and syncs to Git for Prompts cloud when authenticated.
        </p>
        <div className={`${codeBlock} space-y-3`}>
          <div className="text-zinc-500"># 1. Initialize local repository in your current directory</div>
          <div className="text-emerald-400">$ npx gitforprompts init</div>
          <div className="pt-2 text-zinc-500"># 2. Stage and commit a prompt bundle locally</div>
          <div>$ npx gitforprompts add customer-support &quot;You are a support agent&quot; -m &quot;Enforce strict JSON output&quot;</div>
          <div className="pt-2 text-zinc-500"># 3. View visual diff between two versions</div>
          <div>$ npx gitforprompts diff customer-support 1 2</div>
          <div className="pt-2 text-zinc-500"># 4. Push local changes to cloud repository</div>
          <div>$ npx gitforprompts push customer-support</div>
          <div className="pt-2 text-zinc-500"># 5. Pull latest cloud snapshot into your local workspace</div>
          <div>$ npx gitforprompts pull customer-support</div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">2. API authentication and scopes</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          All REST API and MCP requests require an API key passed in the <code className={inlineCode}>Authorization</code> header as a Bearer token. Generate keys in your{' '}
          <Link href="/dashboard/api-keys" className="text-zinc-100 underline underline-offset-4 hover:text-white">
            API Keys dashboard
          </Link>
          .
        </p>
        <div className={codeBlock}>
          <code>Authorization: Bearer gfp_live_your_secret_api_key_here</code>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className={card}>
            <p className="font-mono text-xs text-zinc-200">prompts:read</p>
            <p className="type-small text-zinc-400">Fetch prompt repositories, version history, and active bundles.</p>
          </div>
          <div className={card}>
            <p className="font-mono text-xs text-zinc-200">prompts:write</p>
            <p className="type-small text-zinc-400">Create new prompt repositories and configure evaluation settings.</p>
          </div>
          <div className={card}>
            <p className="font-mono text-xs text-zinc-200">versions:write</p>
            <p className="type-small text-zinc-400">Push new immutable prompt version snapshots from CLI or CI runners.</p>
          </div>
        </div>
      </section>

      <EndpointsSection />

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">4. Rate limiting and RFC headers</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          To protect service availability and prevent token exhaustion, Git for Prompts applies multi-layered token-bucket rate limiting backed by distributed Redis.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className={card}>
            <h3 className="type-h3 text-zinc-100">Standard read and query limit</h3>
            <p className="type-small text-zinc-400">
              <strong className="font-semibold text-zinc-200">60 requests per minute</strong> per client IP address across all read endpoints.
            </p>
          </div>
          <div className={card}>
            <h3 className="type-h3 text-zinc-100">Expensive mutation limit</h3>
            <p className="type-small text-zinc-400">
              <strong className="font-semibold text-zinc-200">20 version creations per minute</strong> per API key to keep database consistency.
            </p>
          </div>
        </div>
        <p className="type-body text-zinc-400 max-w-3xl">
          Every API response includes standard RFC rate limit headers:
        </p>
        <div className={`${codeBlock} space-y-1`}>
          <div>RateLimit-Limit: 60</div>
          <div>RateLimit-Remaining: 59</div>
          <div>RateLimit-Reset: 60</div>
          <div className="text-zinc-500"># On 429 status code:</div>
          <div className="text-amber-400">Retry-After: 60</div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">5. Structured errors</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          All error responses return machine-readable status codes and a human-readable <code className={inlineCode}>hint</code> so autonomous coding agents (Claude, Cursor, Devin) can self-heal when they hit 400, 401, 404, or 429 errors.
        </p>
        <div className={codeBlock}>
          <pre>{`{
  "error": "Prompt not found",
  "code": "PROMPT_NOT_FOUND",
  "hint": "Verify that the prompt ID exists and is owned by the authenticated account. You can discover prompts using GET /api/v1/prompts?name=<name>."
}`}</pre>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">6. Model Context Protocol (MCP) setup</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          Git for Prompts supports Anthropic&apos;s open Model Context Protocol. Connect Cursor, Claude Desktop, or Windsurf to inspect prompts and run evaluations inside your chat agent.
        </p>
        <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-3">
          <h3 className="type-h3 text-zinc-100">
            Cursor / Claude Desktop config (<code className="font-mono text-[0.9em] text-zinc-300">.cursor/mcp.json</code>)
          </h3>
          <div className={codeBlock}>
            <pre>{`{
  "mcpServers": {
    "gitforprompts": {
      "url": "https://gitforprompts.vercel.app/api/v1/mcp",
      "headers": {
        "Authorization": "Bearer gfp_live_YOUR_API_KEY"
      }
    }
  }
}`}</pre>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="type-h2 text-zinc-100">7. Versioning and the 90-day deprecation policy</h2>
        <p className="type-body text-zinc-400 max-w-3xl">
          The API follows semantic URI versioning (<code className={inlineCode}>/api/v1</code>). We guarantee backward compatibility for all stable endpoints.
        </p>
        <div className="rounded-xl border border-zinc-800/90 bg-bg-card p-6 space-y-3">
          <p className="type-body text-zinc-400">
            <strong className="font-semibold text-zinc-200">Deprecation notice:</strong> any endpoint scheduled for retirement will emit standard HTTP <code className={inlineCode}>Deprecation: true</code> and <code className={inlineCode}>Sunset: &lt;HTTP-date&gt;</code> headers.
          </p>
          <p className="type-body text-zinc-400">
            <strong className="font-semibold text-zinc-200">90-day grace period:</strong> deprecated endpoints remain fully functional for at least 90 calendar days after official notification before they are retired.
          </p>
        </div>
      </section>
    </PageShell>
  );
}
