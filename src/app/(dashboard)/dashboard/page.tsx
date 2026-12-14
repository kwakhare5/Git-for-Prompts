import Link from 'next/link';
import { listPromptsForDashboard } from '@/db/queries';
import { getAuthUserId } from '@/lib/auth';
import { DashboardOverview } from '@/components/domain/dashboard/dashboard-overview';
import { CLI_QUICKSTART_URL } from '@/lib/project-info';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  const userId = await getAuthUserId();
  if (!userId) return null;

  const { promptsWithStats, stats } = await listPromptsForDashboard(userId);

  return (
    <DashboardOverview
      prompts={promptsWithStats}
      stats={stats}
      emptyState={
        <div className="panel p-6 sm:p-8 space-y-6 border-white/10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="type-h3 text-zinc-100">No prompts yet</h2>
              <p className="type-small text-zinc-400 max-w-md">
                Create your first prompt in the studio or start a local project with the CLI.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 flex-wrap">
              <Link href="/dashboard/new" className="btn-primary">
                Create prompt
              </Link>
            </div>
          </div>

          <div className="border-t border-white/10 pt-5">
            <a href={CLI_QUICKSTART_URL} className="btn-secondary tab-interactive min-h-11">
              CLI setup
            </a>
          </div>
        </div>
      }
    />
  );
}
