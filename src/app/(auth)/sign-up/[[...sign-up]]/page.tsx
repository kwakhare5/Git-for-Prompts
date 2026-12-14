import Link from 'next/link';
import { SignUp } from '@clerk/nextjs';
import { AuthCardShell } from '@/components/auth/auth-card-shell';
import { getAuthUserId, isClerkConfigured } from '@/lib/auth';
import { clerkAppearance } from '@/lib/clerk-appearance';

export const metadata = { title: 'Get Started' };

export default async function SignUpPage() {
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
    <SignUp
      appearance={clerkAppearance}
      routing="path"
      path="/sign-up"
      signInUrl="/sign-in"
      fallbackRedirectUrl="/dashboard"
    />
  );
}
