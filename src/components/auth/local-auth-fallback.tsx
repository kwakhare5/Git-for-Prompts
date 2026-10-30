import Link from 'next/link';
import Image from 'next/image';
import { Lock } from 'lucide-react';

function GoogleIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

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
    <div className="w-full max-w-md mx-auto p-5 sm:p-6 rounded-xl border border-white/10 bg-bg-card space-y-5">
      <div className="flex flex-col items-center text-center space-y-4">
        <Link href="/" className="flex items-center gap-2.5 min-h-11">
          <Image
            src="/icon.svg"
            alt="Git for Prompts Logo"
            width={32}
            height={32}
            unoptimized
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <span className="text-lg font-semibold text-zinc-100">Git for Prompts</span>
        </Link>
        <div className="space-y-2">
          <h1 className="type-h1 text-zinc-100">{copy.heading}</h1>
          <p className="type-small text-zinc-400 max-w-xs mx-auto">{copy.subtitle}</p>
        </div>
      </div>

      <div className="space-y-4">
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

        <p className="type-small text-zinc-400 text-center">
          {copy.switchPrompt}{' '}
          <Link href={copy.switchHref} className="text-blue-400 font-medium hover:underline inline-flex items-center min-h-11">
            {copy.switchLabel}
          </Link>
        </p>
      </div>
    </div>
  );
}
