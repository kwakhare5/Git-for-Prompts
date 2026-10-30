import { ClerkAuthPanel } from '@/components/auth/clerk-auth-panel';
import { LocalAuthFallback } from '@/components/auth/local-auth-fallback';

export const metadata = { title: 'Get Started' };

const hasClerkKeys = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function SignUpPage() {
  if (!hasClerkKeys) {
    return <LocalAuthFallback mode="sign-up" />;
  }

  return <ClerkAuthPanel mode="sign-up" />;
}
