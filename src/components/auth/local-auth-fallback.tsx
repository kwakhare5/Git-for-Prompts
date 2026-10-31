import Link from 'next/link';
import { Lock } from 'lucide-react';
import { AuthCardShell, GoogleIcon } from './auth-card-shell';

const COPY = {
  'sign-in': {
    heading: 'Sign in to Git for Prompts',
    subtitle: 'Open your prompts, repeat tests, and edit history.',
    submitLabel: 'Open workspace',
    switchPrompt: 'No account yet?',
    switchHref: '/sign-up',
    switchLabel: 'Create one',
    defaultEmail: 'developer@gitforprompts.com',
    defaultPassword: '••••••••••••',
    passwordPlaceholder: undefined,
    showForgotPassword: true,
  },
  'sign-up': {
    heading: 'Create your account',
    subtitle: 'Save prompt versions, run repeat tests, and find what broke.',
    submitLabel: 'Create account',
    switchPrompt: 'Already have an account?',
    switchHref: '/sign-in',
    switchLabel: 'Sign in',
    defaultEmail: undefined,
    defaultPassword: undefined,
    passwordPlaceholder: 'Create a strong password...',
    showForgotPassword: false,
  },
} as const;

export function LocalAuthFallback({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const copy = COPY[mode];

  return (
    <AuthCardShell
      heading={copy.heading}
      subtitle={copy.subtitle}
      footer={
        <p className="type-small text-zinc-400 text-center">
          {copy.switchPrompt}{' '}
          <Link
            href={copy.switchHref}
            className="text-blue-400 font-medium hover:underline inline-flex items-center min-h-11"
          >
            {copy.switchLabel}
          </Link>
        </p>
      }
    >
      <Link href="/dashboard" className="btn-primary w-full">
        <GoogleIcon />
        Continue with Google
      </Link>

      <div className="flex items-center gap-3 type-label text-zinc-500">
        <div className="h-px bg-white/10 flex-1" />
        <span>Or email</span>
        <div className="h-px bg-white/10 flex-1" />
      </div>

      <div className="space-y-1.5 text-left">
        <label htmlFor="email" className="type-label text-zinc-300 block">
          Email
        </label>
        <input
          id="email"
          type="email"
          placeholder="developer@example.com"
          defaultValue={copy.defaultEmail}
          className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-sm text-zinc-100 outline-none focus:border-blue-500/60"
        />
      </div>

      <div className="space-y-1.5 text-left">
        <div className="flex items-center justify-between">
          <label htmlFor="password" className="type-label text-zinc-300 block">
            Password
          </label>
          {copy.showForgotPassword && (
            <span className="type-small text-zinc-500">Forgot password?</span>
          )}
        </div>
        <input
          id="password"
          type="password"
          placeholder={copy.passwordPlaceholder}
          defaultValue={copy.defaultPassword}
          className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-sm text-zinc-100 outline-none focus:border-blue-500/60"
        />
      </div>

      <Link href="/dashboard" className="btn-secondary w-full">
        {copy.submitLabel}
      </Link>

      <div className="rounded-lg border border-yellow-500/25 bg-yellow-500/10 p-3 type-small text-yellow-200 flex items-start gap-2">
        <Lock className="w-4 h-4 shrink-0 mt-0.5 text-yellow-300" strokeWidth={1.5} />
        <div>
          <strong className="font-semibold">Local mode:</strong> add Clerk keys to{' '}
          <code className="font-mono text-[0.9em]">.env.local</code> to enable real sign-in.
        </div>
      </div>
    </AuthCardShell>
  );
}
