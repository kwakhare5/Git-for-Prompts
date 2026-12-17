import {
  listAttempts,
  listHeldOutRuns,
  listHumanLabelsForPrompt,
  listJudgeChecks,
  listTestCases,
  listVersions,
} from '@/db/queries';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
import { loadPromptPageWithUser, promptPageMetadata } from '@/lib/prompt-page';
import { PromptStudioHeader } from '@/components/domain/evals/prompt-studio-header';
import {
  JudgeCheckStudio,
  type LabelableAttemptItem,
} from '@/components/domain/evals/judge-check-studio';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return promptPageMetadata(
    id,
    (name) => (name ? `Judge Check — ${name}` : 'Judge Check'),
    'Judge Check'
  );
}

export default async function PromptJudgeCheckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loaded = await loadPromptPageWithUser(id);
  if (!loaded) return null;
  const { prompt, userId } = loaded;

  const [versions, testCases, humanLabels, judgeChecks, heldOutRuns] = await Promise.all([
    listVersions(userId, id),
    listTestCases(userId, id),
    listHumanLabelsForPrompt(userId, id),
    listJudgeChecks(userId, id),
    listHeldOutRuns(userId, id),
  ]);

  const caseById = new Map(testCases.map((tc) => [tc.id, tc]));
  const versionNumberById: Record<string, number> = {};
  for (const v of versions) {
    versionNumberById[v.id] = v.versionNumber;
  }

  const attemptLists = await Promise.all(versions.map((v) => listAttempts(userId, v.id)));
  const labelableAttempts: { item: LabelableAttemptItem; createdAt: string }[] = [];

  versions.forEach((version, idx) => {
    const list = attemptLists[idx] ?? [];
    for (const attempt of list) {
      if (attempt.status === 'error' || attempt.actualOutput === null) continue;
      const tc = caseById.get(attempt.testCaseId);
      if (!tc) continue;
      labelableAttempts.push({
        item: {
          id: attempt.id,
          runNumber: attempt.runNumber,
          actualOutput: attempt.actualOutput,
          versionNumber: version.versionNumber,
          testCaseName: tc.name,
          inputText: tc.inputText,
          expectedCriteria: tc.expectedCriteria,
        },
        createdAt: attempt.createdAt,
      });
    }
  });

  labelableAttempts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const defaultProviders = resolveEvalProviderConfig();

  return (
    <div className="space-y-6 font-sans">
      <PromptStudioHeader
        promptId={id}
        promptName={prompt.name}
        description={prompt.description}
        latestVersionNumber={versions[0]?.versionNumber ?? null}
        testCount={testCases.length}
      />

      <JudgeCheckStudio
        promptId={id}
        labelableAttempts={labelableAttempts.map(({ item }) => item)}
        initialHumanLabels={humanLabels.map(({ attemptId, label }) => ({ attemptId, label }))}
        initialJudgeChecks={judgeChecks}
        heldOutRuns={heldOutRuns}
        versionNumberById={versionNumberById}
        defaultProviders={defaultProviders}
      />
    </div>
  );
}
