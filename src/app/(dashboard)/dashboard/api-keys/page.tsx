import { getAuthUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { listApiKeys } from '@/lib/actions/api-keys';
import { ApiKeysManager } from '@/components/domain/api-keys/api-keys-manager';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'API Keys · Git for Prompts',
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
    <div className="space-y-6 font-sans">
      <div className="border-b border-zinc-800/90 pb-5">
        <h1 className="type-page-title text-zinc-100 flex items-center gap-2.5">
          <span>API Credentials</span>
        </h1>
        <p className="type-small text-zinc-400 mt-1">
          Generate and manage API keys for Bearer token access to fetch prompts programmatically or sync via CLI (`gitforprompts push` / `gitforprompts pull`).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        <ApiKeysManager initialKeys={keys} />

        <aside className="space-y-4 panel p-5">
          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">REST API Usage</h2>
            <p className="type-small text-zinc-400 font-sans">Fetch latest version at runtime:</p>
            <pre className="bg-bg-page p-3 border border-zinc-800 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`GET /api/v1/prompts/:id/latest
Authorization: Bearer gfp_live_...`}
            </pre>
          </div>

          <hr className="border-zinc-800/80" />

          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">CLI Terminal Auth</h2>
            <p className="type-small text-zinc-400 font-sans">Connect offline local CLI:</p>
            <pre className="bg-bg-page p-3 border border-zinc-800 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`$ gitforprompts auth gfp_live_...`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
