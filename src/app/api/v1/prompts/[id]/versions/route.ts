import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { prompts } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { checkRateLimit, getRateLimitHeaders } from '@/lib/rate-limit';
import { fireWebhooks } from '@/lib/webhooks';
import { authenticateApiKey } from '@/lib/api-auth';
import { insertNextVersion } from '@/lib/actions/versions';
import { createVersionApiSchema, type CreateVersionInput } from '@/lib/validations';
import {
  enforceApiRateLimit,
  internalServerErrorResponse,
  withRateLimitHeaders,
} from '@/lib/api-request';

/**
 * POST /api/v1/prompts/[id]/versions
 *
 * Create a new version via API key auth.
 * Used by the gitforprompts CLI: gitforprompts push <promptId> <file>
 *
 * Body: { content?: string, bundle?: PromptBundle, commitMessage?: string }
 *   — `content` is derived from bundle.userTemplate automatically when bundle is provided
 * Auth: Bearer <api-key>
 */
export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const rateLimit = await enforceApiRateLimit(req);
    if (!rateLimit.allowed) return rateLimit.response;
    const { headers } = rateLimit;

    const authResult = await authenticateApiKey(req, 'versions:write');
    if (authResult instanceof NextResponse) {
      return withRateLimitHeaders(authResult, headers);
    }
    const { ownerId, keyId } = authResult;

    try {
      const expensiveRl = await checkRateLimit(`expensive:${keyId}`);
      if (!expensiveRl.success) {
        return NextResponse.json(
          {
            error: 'Expensive operations rate limit exceeded. Max 20 version creations per minute.',
            code: 'RATE_LIMIT_EXCEEDED',
            hint: 'Throttle push operations to stay within 20 version creations per minute per key.',
          },
          { status: 429, headers: getRateLimitHeaders(expensiveRl) }
        );
      }
    } catch (err) {
      console.error('[POST /versions] Rate limiter failed (expensive operation fail-closed):', err);
      return NextResponse.json(
        {
          error: 'Service temporarily unavailable. Please try again later.',
          code: 'SERVICE_UNAVAILABLE',
          hint: 'The rate limiter service is temporarily unavailable. Retry after 60 seconds.',
        },
        { status: 503, headers: { 'Retry-After': '60' } }
      );
    }

    const { id: promptId } = await params;

    let validated: CreateVersionInput;
    try {
      const raw: unknown = await req.json();
      validated = createVersionApiSchema.parse({
        ...(raw !== null && typeof raw === 'object' ? raw : {}),
        promptId,
      });
    } catch {
      return NextResponse.json(
        {
          error: 'Invalid request body',
          code: 'INVALID_REQUEST_BODY',
          hint: 'Provide either `content` (string <= 100,000 chars) or a valid `bundle` object, and optional `commitMessage` (string <= 500 chars).',
        },
        { status: 400, headers }
      );
    }

    const [prompt] = await db
      .select()
      .from(prompts)
      .where(eq(prompts.id, promptId));

    if (!prompt || prompt.ownerId !== ownerId) {
      return NextResponse.json(
        {
          error: 'Prompt not found',
          code: 'PROMPT_NOT_FOUND',
          hint: 'Verify that the prompt ID exists and is owned by the authenticated account. You can discover prompts using GET /api/v1/prompts?name=<name>.',
        },
        { status: 404, headers }
      );
    }

    const newVersion = await db.transaction((tx) =>
      insertNextVersion(tx, {
        promptId,
        content: validated.content ?? '',
        bundle: validated.bundle,
        commitMessage: validated.commitMessage,
        createdBy: ownerId,
      })
    );

    void fireWebhooks(ownerId, {
      event: 'version.created',
      promptId,
      promptName: prompt.name,
      versionId: newVersion.id,
      versionNumber: newVersion.versionNumber,
      commitMessage: newVersion.commitMessage ?? null,
      variables: newVersion.variables,
      createdAt: newVersion.createdAt,
    });

    return NextResponse.json(
      {
        versionId: newVersion.id,
        versionNumber: newVersion.versionNumber,
        variables: newVersion.variables,
        bundle: newVersion.bundle ?? null,
        createdAt: newVersion.createdAt,
      },
      { status: 201, headers }
    );
  } catch {
    return internalServerErrorResponse();
  }
}
