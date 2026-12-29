import { SignIn } from '@clerk/nextjs';
import { renderAuthFallbackCard } from '@/components/auth/auth-card-shell';
import { clerkAppearance } from '@/lib/clerk-appearance';

export const metadata = { title: 'Sign in' };

export default async function SignInPage() {
  const fallback = await renderAuthFallbackCard();
  if (fallback) return fallback;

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
