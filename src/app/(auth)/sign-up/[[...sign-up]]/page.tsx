import { SignUp } from '@clerk/nextjs';
import { renderAuthFallbackCard } from '@/components/auth/auth-card-shell';
import { clerkAppearance } from '@/lib/clerk-appearance';

export const metadata = { title: 'Sign up' };

export default async function SignUpPage() {
  const fallback = await renderAuthFallbackCard();
  if (fallback) return fallback;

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
