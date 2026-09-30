import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getRateLimitHeaders } from '@/lib/rate-limit';

export type RateLimitHeaders = Record<string, string>;

type RateLimitGate =
  | { allowed: true; headers: RateLimitHeaders }
  | { allowed: false; response: NextResponse };

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    req.headers.get('x-real-ip') ??
    '127.0.0.1'
  );
}

export async function enforceApiRateLimit(req: NextRequest): Promise<RateLimitGate> {
  const result = await checkRateLimit(`api:${getClientIp(req)}`);
  const headers = getRateLimitHeaders(result);

  if (!result.success) {
    return {
      allowed: false,
      response: NextResponse.json(
        {
          error: 'Rate limit exceeded. Max 60 requests per minute.',
          code: 'RATE_LIMIT_EXCEEDED',
          hint: 'Throttle requests according to RateLimit-Reset and Retry-After headers.',
        },
        { status: 429, headers }
      ),
    };
  }

  return { allowed: true, headers };
}

export function withRateLimitHeaders(
  response: NextResponse,
  headers: RateLimitHeaders
): NextResponse {
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export function internalServerErrorResponse(): NextResponse {
  return NextResponse.json(
    {
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR',
      hint: 'An unexpected server error occurred. Please try again later or open an issue on GitHub.',
    },
    { status: 500 }
  );
}
