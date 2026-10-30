import { getAuthUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listApiKeys } from '@/lib/actions/api-keys';
import { ApiKeysManager } from '@/components/domain/api-keys/api-keys-manager';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'API Keys',
  description: 'Generate and manage API keys to fetch your prompts programmatically.',
};

export default async function ApiKeysPage() {
  const userId = await getAuthUserId();
  if (!userId) redirect('/sign-in');

  const rawKeys = await listApiKeys();

  const keys = rawKeys.map((k) => ({
    ...k,
    createdAt: k.createdAt.toISOString(),
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
  }));

  return (
    <div className="space-y-5 font-sans">
      <div className="border-b border-white/10 pb-4">
        <h1 className="type-page-title text-zinc-100 flex items-center gap-2.5">
          <span>API keys</span>
        </h1>
        <p className="type-small text-zinc-400 mt-1">
          Create and revoke keys for fetching prompts from your app or syncing from the CLI (
          <code className="font-mono text-xs text-zinc-300">gitforprompts push</code> /{' '}
          <code className="font-mono text-xs text-zinc-300">pull</code>).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <ApiKeysManager initialKeys={keys} />

        <aside className="space-y-4 panel p-4 md:p-5">
          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">Fetch latest prompt</h2>
            <p className="type-small text-zinc-400 font-sans">Read the current version from your app:</p>
            <pre className="bg-bg-panel p-3 border border-white/10 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`GET /api/v1/prompts/:id/latest
Authorization: Bearer gfp_live_...`}
            </pre>
          </div>

          <hr className="border-white/10" />

          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">Connect the CLI</h2>
            <p className="type-small text-zinc-400 font-sans">Save your key once in your terminal:</p>
            <pre className="bg-bg-panel p-3 border border-white/10 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`$ gitforprompts auth gfp_live_...`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
