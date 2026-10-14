import { listWebhooks } from '@/lib/actions/webhooks';
import { WebhooksClient } from './webhooks-client';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Webhooks · Git for Prompts',
  description: 'Register webhook URLs to receive notifications when new prompt versions are saved.',
};

export default async function WebhooksPage() {
  const existingWebhooks = await listWebhooks().catch(() => []);

  return (
    <div className="space-y-6 font-sans">
      <div className="border-b border-zinc-800/90 pb-5">
        <h1 className="type-page-title text-zinc-100 flex items-center gap-2.5">
          <span>Webhooks Delivery</span>
        </h1>
        <p className="type-small text-zinc-400 mt-1">
          Receive HMAC-SHA256 signed HTTP POST payloads instantly whenever a new prompt version is committed.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        <WebhooksClient webhooks={existingWebhooks} />

        <aside className="space-y-4 panel p-5">
          <div className="space-y-2">
            <h2 className="type-label text-zinc-100">Payload Structure</h2>
            <pre className="bg-bg-page p-3 border border-zinc-800 rounded-lg text-zinc-200 type-small leading-relaxed overflow-x-auto font-mono">
{`POST /your-webhook-endpoint
Content-Type: application/json
X-GFP-Signature: sha256=<hmac>
X-GFP-Event: version.created

{
  "event": "version.created",
  "promptId": "...",
  "versionNumber": 3
}`}
            </pre>
          </div>
        </aside>
      </div>
    </div>
  );
}
