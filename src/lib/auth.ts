import { auth } from '@clerk/nextjs/server';

export function isClerkConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
  );
}

export async function getAuthUserId(): Promise<string | null> {
  const res = await auth().catch(() => null);
  if (res?.userId) {
    return res.userId;
  }

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  if (process.env.NODE_ENV === 'development' && !isClerkConfigured()) {
    return 'user_local_dev';
  }

  return null;
}
