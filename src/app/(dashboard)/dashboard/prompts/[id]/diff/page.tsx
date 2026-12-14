import Link from 'next/link';
import { diffBundles, diffWords } from '@gfp/core';
import { getOldestVersion, getVersion } from '@/db/queries';
import { DiffViewer } from '@/components/domain/diff/diff-viewer';
import { DiffVersionSelector } from '@/components/domain/diff/diff-version-selector';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import { formatVersionLabel } from '@/lib/format-version-label';
import {
  getRecentVersions,
  getTestCaseCount,
  isValidUuid,
  loadPromptPageWithUser,
  promptPageMetadata,
} from '@/lib/prompt-page';
import type { VersionRecord } from '@/lib/prompt-page';

export const dynamic = 'force-dynamic';

function formatVersionForDiff(version: VersionRecord): string {
  const { bundle } = version;
  const { modelConfig, responseFormat } = bundle;
  const modelParts = [
    `${modelConfig.provider}/${modelConfig.model}`,
    `temp=${modelConfig.temperature ?? 0.7}`,
    `maxTokens=${modelConfig.maxTokens ?? 1024}`,
  ];
  if (modelConfig.topP !== undefined) {
    modelParts.push(`topP=${modelConfig.topP}`);
  }
  const formatLine = responseFormat?.type ?? 'text';
  const lines = [
    `[model] ${modelParts.join(', ')}`,
    `[responseFormat] ${formatLine}`,
  ];
  if (responseFormat?.type === 'json_schema' && responseFormat.schema) {
    lines.push(`[responseFormat.schema] ${JSON.stringify(responseFormat.schema, null, 2)}`);
  }
  lines.push(
    '',
    '[systemPrompt]',
    bundle.systemPrompt || '(empty)',
    '',
    '[userTemplate]',
    bundle.userTemplate
  );

  return lines.join('\n');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(id, (name) => (name ? `Diff — ${name}` : 'Diff'), 'Diff');
}

export default async function DiffPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id } = await params;
  const { from, to } = await searchParams;
  const loaded = await loadPromptPageWithUser(id);
  if (!loaded) return null;
  const { prompt, userId } = loaded;

  const [recentVersions, testCaseCount] = await Promise.all([
    getRecentVersions(id),
    getTestCaseCount(id),
  ]);

  const latestVersionNumber = recentVersions[0]?.versionNumber ?? null;
  const hasEnoughVersions = recentVersions.length >= 2;

  if (!hasEnoughVersions) {
    return (
      <div className="space-y-6 font-sans">
        <PromptStudioHeader
          promptId={id}
          promptName={prompt.name}
          description={prompt.description}
          latestVersionNumber={latestVersionNumber}
          testCount={testCaseCount}
          actionVariant="none"
        />

        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 py-14 px-6 text-center text-zinc-400 bg-bg-card">
          <h2 className="type-h3 text-zinc-200 mb-1">Need at least 2 commit snapshots</h2>
          <p className="type-small text-zinc-400 mb-5">
            Create another version of this prompt bundle to view side-by-side diffs.
          </p>
          <Link href={`/dashboard/prompts/${id}/edit`} className="btn-primary btn-interactive">
            + Create New Version
          </Link>
        </div>
      </div>
    );
  }

  async function resolveVersion(
    requestedId: string | undefined,
    fallback: 'oldest' | 'newest'
  ): Promise<VersionRecord> {
    if (requestedId && isValidUuid(requestedId)) {
      const inWindow = recentVersions.find((v) => v.id === requestedId);
      if (inWindow) return inWindow;

      const direct = await getVersion(userId, requestedId);
      if (direct && direct.promptId === id) return direct;
    }

    if (fallback === 'newest') {
      return recentVersions[0];
    }

    const oldest = await getOldestVersion(userId, id);
    return oldest ?? recentVersions[recentVersions.length - 1];
  }

  const fromVersion = await resolveVersion(from, 'oldest');
  const toVersion = await resolveVersion(to, 'newest');

  const selectorVersions = [fromVersion, toVersion].reduce<VersionRecord[]>(
    (acc, v) => (acc.some((x) => x.id === v.id) ? acc : [...acc, v]),
    recentVersions
  );

  const fromLabel = formatVersionLabel(fromVersion, '·');
  const toLabel = formatVersionLabel(toVersion, '·');

  const bundleDiff = diffBundles(fromVersion.bundle, toVersion.bundle);
  const wordDiffs = bundleDiff.fields
    .filter(
      (field) =>
        field.type !== 'unchanged' &&
        (field.field === 'systemPrompt' || field.field === 'userTemplate')
    )
    .map((field) => ({
      field: field.field,
      segments: diffWords(field.before ?? '', field.after ?? ''),
    }));

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={prompt.description}
        latestVersionNumber={latestVersionNumber}
        testCount={testCaseCount}
        actionVariant="secondary"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-bg-card p-4">
        <p className="type-small text-zinc-200 font-semibold">
          Comparing snapshot v{fromVersion.versionNumber} &rarr; v{toVersion.versionNumber}
        </p>

        <DiffVersionSelector
          promptId={id}
          versions={selectorVersions}
          fromId={fromVersion.id}
          toId={toVersion.id}
        />
      </div>

      <DiffViewer
        originalContent={formatVersionForDiff(fromVersion)}
        modifiedContent={formatVersionForDiff(toVersion)}
        originalLabel={fromLabel}
        modifiedLabel={toLabel}
        bundleDiffSummary={bundleDiff.summary}
        wordDiffs={wordDiffs}
        height="calc(100vh - 320px)"
      />
    </div>
  );
}
