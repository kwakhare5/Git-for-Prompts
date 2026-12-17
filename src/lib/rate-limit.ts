const WINDOW_MS = 60_000;
const EVAL_LIMIT = 20;
const requestsByUser = new Map<string, number[]>();

interface RateLimitResult {
  success: boolean;
  remaining: number;
  limit: number;
  reset: number;
}

export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const nowSeconds = Math.ceil(Date.now() / 1000);
  const headers: Record<string, string> = {
    'RateLimit-Limit': String(result.limit),
    'RateLimit-Remaining': String(result.remaining),
    'RateLimit-Reset': String(result.reset),
  };
  if (!result.success) {
    headers['Retry-After'] = String(Math.max(1, result.reset - nowSeconds));
  }
  return headers;
}

export function checkEvalRateLimit(userId: string): RateLimitResult {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;

  if (requestsByUser.size >= 500) {
    for (const [key, timestamps] of requestsByUser) {
      if (timestamps.every((ts) => ts <= windowStart)) requestsByUser.delete(key);
    }
  }

  const active = (requestsByUser.get(userId) ?? []).filter((ts) => ts > windowStart);
  const allowed = active.length < EVAL_LIMIT;
  if (allowed) active.push(now);
  requestsByUser.set(userId, active);

  const oldest = active[0] ?? now;
  return {
    success: allowed,
    remaining: Math.max(0, EVAL_LIMIT - active.length),
    limit: EVAL_LIMIT,
    reset: Math.ceil((oldest + WINDOW_MS) / 1000),
  };
}
