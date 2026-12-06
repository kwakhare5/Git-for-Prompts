import { auth } from '@clerk/nextjs/server';

/**
 * Returns the current authenticated user ID.
 * 1. Attempts to call Clerk's auth().
 * 2. If auth() succeeds and returns a userId, returns that userId.
 * 3. If auth() returns null or fails (e.g. offline dev without Clerk keys configured),
 *    falls back to 'user_local_dev' in local development only.
 */
export async function getAuthUserId(): Promise<string | null> {
  const res = await auth().catch(() => null);
  if (res?.userId) {
    return res.userId;
  }

  // Production environments MUST fail closed — no local auth fallback allowed in production
  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  // Local development only: if Clerk keys are absent, fallback to 'user_local_dev'
  const hasClerkKeys = Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );

  if (process.env.NODE_ENV === 'development' && !hasClerkKeys) {
    return 'user_local_dev';
  }

  return null;
}

