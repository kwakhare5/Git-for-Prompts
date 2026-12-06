import { redirect } from "next/navigation";
import { ClerkProvider } from "@clerk/nextjs";
import { getAuthUserId } from "@/lib/auth";
import { db } from "@/db";
import { prompts, versions } from "@/db/schema";
import { eq, desc, count } from "drizzle-orm";
import { DashboardShell, DashboardSidebar } from "@/components/layout/dashboard-sidebar";
import { TopHeaderBar } from "@/components/layout/top-header-bar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await getAuthUserId();
  if (!userId) redirect("/sign-in");

  const userPrompts = await db
    .select({
      id: prompts.id,
      name: prompts.name,
      versionCount: count(versions.id),
    })
    .from(prompts)
    .leftJoin(versions, eq(versions.promptId, prompts.id))
    .where(eq(prompts.ownerId, userId))
    .groupBy(prompts.id, prompts.name, prompts.updatedAt)
    .orderBy(desc(prompts.updatedAt));

  const shell = (
    <DashboardShell prompts={userPrompts}>
      <div className="min-h-screen bg-bg-page text-zinc-100 font-sans antialiased flex selection:bg-blue-500/20 selection:text-blue-200">
        {/* Persistent Left Application Sidebar (desktop md+ only; phones use the drawer) */}
        <div className="hidden md:flex shrink-0">
          <DashboardSidebar prompts={userPrompts} isDemo={false} />
        </div>

        {/* Main Full-Bleed Scrollable Viewport Canvas with Sticky Top Bar */}
        <div className="flex-1 min-w-0 flex flex-col h-screen overflow-hidden">
          <TopHeaderBar />
          <main className="flex-1 min-w-0 p-4 md:p-6 overflow-y-auto max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </DashboardShell>
  );

  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <ClerkProvider>{shell}</ClerkProvider>
  ) : (
    shell
  );
}
