import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkEvalRateLimit, getRateLimitHeaders } from '../rate-limit';

describe('Evaluation Sliding-Window Rate Limiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces 20 requests per minute per user and emits RFC rate-limit headers', () => {
    const userId = `rl_user_${Math.random()}`;
    for (let i = 1; i <= 20; i++) {
      const res = checkEvalRateLimit(userId);
      expect(res.success).toBe(true);
      expect(res.limit).toBe(20);
      expect(res.remaining).toBe(20 - i);
    }

    const blocked = checkEvalRateLimit(userId);
    expect(blocked.success).toBe(false);
    expect(blocked.remaining).toBe(0);

    const headers = getRateLimitHeaders(blocked);
    expect(headers['RateLimit-Limit']).toBe('20');
    expect(headers['RateLimit-Remaining']).toBe('0');
    expect(Number(headers['Retry-After'])).toBeGreaterThanOrEqual(1);
  });

  it('isolates quotas across different users', () => {
    const userA = `rl_user_a_${Math.random()}`;
    const userB = `rl_user_b_${Math.random()}`;

    for (let i = 0; i < 20; i++) {
      expect(checkEvalRateLimit(userA).success).toBe(true);
    }
    expect(checkEvalRateLimit(userA).success).toBe(false);

    const userBRes = checkEvalRateLimit(userB);
    expect(userBRes.success).toBe(true);
    expect(userBRes.remaining).toBe(19);
  });

  it('slides the window and allows requests again after 60 seconds', () => {
    const userId = `rl_slide_${Math.random()}`;
    for (let i = 0; i < 20; i++) {
      checkEvalRateLimit(userId);
    }
    expect(checkEvalRateLimit(userId).success).toBe(false);

    vi.advanceTimersByTime(60_001);
    const recovered = checkEvalRateLimit(userId);
    expect(recovered.success).toBe(true);
    expect(recovered.remaining).toBe(19);
  });
});
