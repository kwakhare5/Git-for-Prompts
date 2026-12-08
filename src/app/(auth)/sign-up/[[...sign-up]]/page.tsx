import Link from 'next/link';
import { ClerkAuthPanel } from '@/components/auth/clerk-auth-panel';
import { LocalAuthFallback } from '@/components/auth/local-auth-fallback';
import { AuthCardShell } from '@/components/auth/auth-card-shell';
import { getAuthUserId } from '@/lib/auth';

export const metadata = { title: 'Get Started' };

const hasClerkKeys = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default async function SignUpPage() {
  if (!hasClerkKeys) {
    return <LocalAuthFallback mode="sign-up" />;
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

  return <ClerkAuthPanel mode="sign-up" />;
}
