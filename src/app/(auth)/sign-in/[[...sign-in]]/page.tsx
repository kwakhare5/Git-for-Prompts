import Link from 'next/link';
import { SignIn } from '@clerk/nextjs';
import { AuthCardShell } from '@/components/auth/auth-card-shell';
import { getAuthUserId, isClerkConfigured } from '@/lib/auth';
import { clerkAppearance } from '@/lib/clerk-appearance';

export const metadata = { title: 'Sign In' };

export default async function SignInPage() {
  if (!isClerkConfigured()) {
    return (
      <AuthCardShell heading="Local dev mode" subtitle="Local dev mode — Clerk keys not configured">
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      </AuthCardShell>
    );
  }

  const userId = await getAuthUserId();
  if (userId) {
    return (
      <AuthCardShell
        heading="Already signed in"
        subtitle="You are signed in. Open your prompts and test workspace."
      >
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      </AuthCardShell>
    );
  }

  return (
    <SignIn
      appearance={clerkAppearance}
      routing="path"
      path="/sign-in"
      signUpUrl="/sign-up"
      fallbackRedirectUrl="/dashboard"
    />
  );
}
