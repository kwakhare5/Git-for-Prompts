import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { prompts, versions } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { interpolateVariables } from '@gfp/core';
import { authenticateApiKey } from '@/lib/api-auth';
import {
  enforceApiRateLimit,
  internalServerErrorResponse,
  withRateLimitHeaders,
} from '@/lib/api-request';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const rateLimit = await enforceApiRateLimit(req);
    if (!rateLimit.allowed) return rateLimit.response;
    const { headers } = rateLimit;

    const authResult = await authenticateApiKey(req, 'prompts:read');
    if (authResult instanceof NextResponse) {
      return withRateLimitHeaders(authResult, headers);
    }
    const { ownerId } = authResult;

    const { id: promptId } = await params;
    if (!uuidSchema.safeParse(promptId).success) {
      return NextResponse.json(
        {
          error: 'Invalid prompt ID',
          code: 'INVALID_PROMPT_ID',
          hint: 'Provide a valid UUID prompt identifier.',
        },
        { status: 400, headers },
      );
    }

    const [[prompt], [latest]] = await Promise.all([
      db.select().from(prompts).where(eq(prompts.id, promptId)),
      db.select().from(versions)
        .where(eq(versions.promptId, promptId))
        .orderBy(desc(versions.versionNumber))
        .limit(1),
    ]);

    if (!prompt || prompt.ownerId !== ownerId) {
      return NextResponse.json(
        {
          error: 'Prompt not found',
          code: 'PROMPT_NOT_FOUND',
          hint: 'Verify that the prompt ID exists and is owned by the authenticated account. You can discover prompts using GET /api/v1/prompts?name=<name>.',
        },
        { status: 404, headers },
      );
    }

    if (!latest) {
      return NextResponse.json(
        {
          error: 'This prompt has no versions yet',
          code: 'NO_VERSIONS_FOUND',
          hint: 'Create an initial version by calling POST /api/v1/prompts/:id/versions or using the CLI command `gitforprompts push`.',
        },
        { status: 404, headers },
      );
    }

    const variableValues: Record<string, string> = {};
    for (const [key, val] of req.nextUrl.searchParams.entries()) {
      const match = key.match(/^variables\[([a-zA-Z_][a-zA-Z0-9_]*)\]$/);
      if (match) variableValues[match[1]] = val;
    }

    const hasVars = Object.keys(variableValues).length > 0;
    const content = hasVars
      ? interpolateVariables(latest.content, variableValues)
      : latest.content;

    return NextResponse.json(
      {
        promptId: prompt.id,
        promptName: prompt.name,
        versionNumber: latest.versionNumber,
        commitMessage: latest.commitMessage ?? null,
        content,
        variables: latest.variables ?? [],
        bundle: latest.bundle ?? null,
        createdAt: latest.createdAt,
      },
      { headers },
    );
  } catch {
    return internalServerErrorResponse();
  }
}
