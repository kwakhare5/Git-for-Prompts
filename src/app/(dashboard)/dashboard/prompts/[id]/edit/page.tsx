import { db } from '@/db';
import { versions } from '@/db/schema';
import { desc, eq } from 'drizzle-orm';
import { PromptEditor } from '@/components/domain/prompts/prompt-editor';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { getTestCaseCount, loadPromptPage, promptPageMetadata } from '@/lib/prompt-page';
import type { Metadata } from 'next';
import type { PromptBundle } from '@gfp/core';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return promptPageMetadata(
    id,
    (name) => (name ? `Edit — ${name}` : 'Edit Prompt'),
    'Edit Prompt'
  );
}

export default async function EditPromptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const prompt = await loadPromptPage(id);
  if (!prompt) return null;

  const [[latestVersion], testCaseCount] = await Promise.all([
    db
      .select()
      .from(versions)
      .where(eq(versions.promptId, id))
      .orderBy(desc(versions.versionNumber))
      .limit(1),
    getTestCaseCount(id),
  ]);

  const initialContent = latestVersion?.content ?? '';

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={
          latestVersion
            ? `New commit snapshot based on v${latestVersion.versionNumber}`
            : 'Initial commit snapshot'
        }
        latestVersionNumber={latestVersion?.versionNumber ?? null}
        testCount={testCaseCount}
        actionVariant="none"
      />

      <PromptEditor
        promptId={id}
        initialContent={initialContent}
        initialBundle={(latestVersion?.bundle as PromptBundle) ?? null}
      />
    </div>
  );
}
