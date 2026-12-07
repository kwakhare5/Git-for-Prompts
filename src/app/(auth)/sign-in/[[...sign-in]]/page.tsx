import Link from 'next/link';
import { ClerkAuthPanel } from '@/components/auth/clerk-auth-panel';
import { LocalAuthFallback } from '@/components/auth/local-auth-fallback';
import { getAuthUserId } from '@/lib/auth';

export const metadata = { title: 'Sign In' };

const hasClerkKeys = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default async function SignInPage() {
  if (!hasClerkKeys) {
    return <LocalAuthFallback mode="sign-in" />;
  }

  const userId = await getAuthUserId();
  if (userId) {
    return (
      <div className="w-full max-w-md mx-auto p-5 sm:p-6 rounded-xl border border-white/10 bg-bg-card text-center space-y-4">
        <h1 className="type-h2 text-zinc-100">Already signed in</h1>
        <p className="type-small text-zinc-400">
          You are signed in. Open your prompts and test workspace.
        </p>
        <Link href="/dashboard" className="btn-primary w-full">
          Open studio
        </Link>
      </div>
    );
  }

  return <ClerkAuthPanel mode="sign-in" />;
}
