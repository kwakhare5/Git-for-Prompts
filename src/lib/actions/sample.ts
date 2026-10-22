'use server';

import { getAuthUserId } from '@/lib/auth';
import { db } from '@/db';
import { prompts, versions, testCases } from '@/db/schema';
import { revalidatePath } from 'next/cache';
import { and, eq, like } from 'drizzle-orm';
import { handleActionError } from '@/lib/action-error';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  DEFAULT_GROQ_EXECUTION_MODEL,
  extractBundleVariables,
  extractContentFromBundle,
  type PromptBundle,
} from '@gfp/core';

// ─────────────────────────────────────────────────────────────────────────────
// createSamplePrompt — one-click starter bundle.
//
// The prompts table has a UNIQUE index on (owner_id, name), so a fixed name
// silently fails on every click after the first. Instead we pick the first
// free name in the sequence code-reviewer-v3, code-reviewer-v3-2, … — the
// whole bundle (prompt + version 1 + initial test case) is created here in
// one action so a partial bundle can't be left behind by a client that
// navigates away mid-sequence.
// ─────────────────────────────────────────────────────────────────────────────

const SAMPLE_BASE_NAME = 'code-reviewer-v3';
const MAX_NAME_ATTEMPTS = 50;

const SAMPLE_DESCRIPTION = 'Senior Automated Code Reviewer & Static Analysis Engine.';

const SAMPLE_BUNDLE: PromptBundle = {
  systemPrompt:
    'You are an expert senior code reviewer. Analyze the submitted code snippet for security vulnerabilities, performance bottlenecks, and code style flaws. Return valid JSON adhering strictly to the output schema.',
  userTemplate:
    'Review the following {{language}} submission:\n\n```\n{{codeSnippet}}\n```\n\nReturn JSON with fields: securityScore, issues (array of strings), and recommendations.',
  modelConfig: {
    provider: 'groq',
    model: DEFAULT_GROQ_EXECUTION_MODEL,
    temperature: 0.2,
    maxTokens: 2048,
  },
  tools: [],
  responseFormat: { type: 'json_object' },
};

const SAMPLE_TEST_CASE = {
  name: 'Security Vulnerability Test Case',
  inputText:
    'Review the following typescript submission:\n\n```\nconst query = "SELECT * FROM users WHERE id = " + req.query.id;\n```',
  expectedCriteria: 'Must identify SQL injection vulnerability and recommend parameterized query.',
} as const;

function candidateName(attempt: number): string {
  return attempt === 0 ? SAMPLE_BASE_NAME : `${SAMPLE_BASE_NAME}-${attempt + 1}`;
}

export async function createSamplePrompt(): Promise<{ id: string }> {
  const userId = await getAuthUserId();
  if (!userId) throw new Error('Unauthorized');

  const { success } = await checkRateLimit(`expensive:${userId}`);
  if (!success) throw new Error('Rate limit exceeded. Please wait a minute before creating more prompts.');

  try {
    // Find a free name for this owner. `like` narrows the scan; the bounded
    // loop guarantees we either find a free slot or fail loudly.
    const existing = await db
      .select({ name: prompts.name })
      .from(prompts)
      .where(and(eq(prompts.ownerId, userId), like(prompts.name, `${SAMPLE_BASE_NAME}%`)));

    const takenNames = new Set(existing.map((row) => row.name));

    let name: string | null = null;
    for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
      const candidate = candidateName(attempt);
      if (!takenNames.has(candidate)) {
        name = candidate;
        break;
      }
    }

    if (!name) {
      throw new Error(
        `Could not create the starter bundle: all ${MAX_NAME_ATTEMPTS} sample names (${SAMPLE_BASE_NAME} …) are already taken.`
      );
    }
    const resolvedName = name;

    const prompt = await db.transaction(async (tx) => {
      const [createdPrompt] = await tx
        .insert(prompts)
        .values({
          name: resolvedName,
          description: SAMPLE_DESCRIPTION,
          ownerId: userId,
        })
        .returning({ id: prompts.id });

      const [createdVersion] = await tx
        .insert(versions)
        .values({
          promptId: createdPrompt.id,
          versionNumber: 1,
          content: extractContentFromBundle(SAMPLE_BUNDLE),
          bundle: SAMPLE_BUNDLE,
          commitMessage: 'Initial code reviewer bundle commit',
          createdBy: userId,
          variables: extractBundleVariables(SAMPLE_BUNDLE),
        })
        .returning({ id: versions.id });

      await tx
        .update(prompts)
        .set({ currentVersionId: createdVersion.id, updatedAt: new Date() })
        .where(eq(prompts.id, createdPrompt.id));

      await tx.insert(testCases).values({
        promptId: createdPrompt.id,
        name: SAMPLE_TEST_CASE.name,
        inputText: SAMPLE_TEST_CASE.inputText,
        expectedCriteria: SAMPLE_TEST_CASE.expectedCriteria,
      });

      return createdPrompt;
    });

    revalidatePath('/dashboard');
    return { id: prompt.id };
  } catch (err) {
    handleActionError(err, 'Failed to create sample prompt');
  }
}
