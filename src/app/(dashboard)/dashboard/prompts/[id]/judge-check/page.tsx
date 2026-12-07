import { getAuthUserId } from '@/lib/auth';
import { resolveEvalProviderConfig } from '@/lib/ai-provider';
import { createPostgresStorage } from '@/lib/db-storage';
import { loadPromptPage, promptPageMetadata } from '@/lib/prompt-page';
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
  const prompt = await loadPromptPage(id);
  const userId = await getAuthUserId();
  if (!prompt || !userId) return null;

  const storage = createPostgresStorage(userId);
  const [versions, testCases, humanLabels, judgeChecks, heldOutRuns] = await Promise.all([
    storage.listVersions(id),
    storage.listTestCases(id),
    storage.listHumanLabelsForPrompt(id),
    storage.listJudgeChecks(id),
    storage.listHeldOutRuns(id),
  ]);

  const caseById = new Map(testCases.map((tc) => [tc.id, tc]));
  const versionNumberById: Record<string, number> = {};
  for (const v of versions) {
    versionNumberById[v.id] = v.versionNumber;
  }

  const attemptLists = await Promise.all(versions.map((v) => storage.listAttempts(v.id)));
  const labelableAttempts: LabelableAttemptItem[] = [];

  versions.forEach((version, idx) => {
    const list = attemptLists[idx] ?? [];
    for (const attempt of list) {
      if (attempt.status === 'error' || attempt.actualOutput === null) continue;
      const tc = caseById.get(attempt.testCaseId);
      if (!tc) continue;
      labelableAttempts.push({
        attempt,
        versionNumber: version.versionNumber,
        testCaseName: tc.name,
        inputText: tc.inputText,
        expectedCriteria: tc.expectedCriteria,
      });
    }
  });

  labelableAttempts.sort(
    (a, b) => Date.parse(b.attempt.createdAt) - Date.parse(a.attempt.createdAt)
  );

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
        labelableAttempts={labelableAttempts}
        initialHumanLabels={humanLabels}
        initialJudgeChecks={judgeChecks}
        heldOutRuns={heldOutRuns}
        versionNumberById={versionNumberById}
        defaultProviders={defaultProviders}
      />
    </div>
  );
}
