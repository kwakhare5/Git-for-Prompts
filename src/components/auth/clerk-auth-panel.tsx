'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClerkLoaded, ClerkLoading, useSignIn, useSignUp } from '@clerk/nextjs';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { AuthCardShell, GoogleIcon } from './auth-card-shell';

interface ClerkAuthPanelProps {
  mode: 'sign-in' | 'sign-up';
}

type SignInStep =
  | 'credentials'
  | 'second-factor'
  | 'reset-request'
  | 'reset-verify'
  | 'reset-password';

type SecondFactorMethod = 'email_code' | 'phone_code' | 'totp' | 'backup_code';
type SignUpStep = 'form' | 'verify-email';

function extractErrorMessage(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Something went wrong. Please try again.';
  if ('longMessage' in err && typeof err.longMessage === 'string' && err.longMessage.trim()) {
    return err.longMessage;
  }
  if ('message' in err && typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return 'Authentication failed. Please check your details and try again.';
}

function isFieldErrorLike(value: unknown): value is { message?: string; longMessage?: string } {
  return Boolean(value && typeof value === 'object');
}

function getFieldOrGlobalError(
  errors:
    | {
        fields?: object;
        global?: Array<{ message?: string; longMessage?: string }> | null;
      }
    | null
    | undefined
): string | null {
  if (!errors) return null;
  if (errors.fields) {
    for (const fieldError of Object.values(errors.fields)) {
      if (isFieldErrorLike(fieldError)) return extractErrorMessage(fieldError);
    }
  }
  if (errors.global && errors.global.length > 0) {
    return extractErrorMessage(errors.global[0]);
  }
  return null;
}

function AuthLoadingSkeleton({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setStalled(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AuthCardShell
      heading={mode === 'sign-in' ? 'Sign in to Git for Prompts' : 'Create your account'}
      subtitle={
        mode === 'sign-in'
          ? 'Open your prompts, repeat tests, and edit history.'
          : 'Save prompt versions, run repeat tests, and find what broke.'
      }
    >
      <div aria-busy="true" aria-label="Loading authentication form" className="space-y-4">
        <div className="h-11 md:h-9 w-full rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
        <div className="space-y-1.5">
          <div className="h-3.5 w-16 rounded bg-bg-panel animate-pulse" />
          <div className="h-11 md:h-9 w-full rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3.5 w-20 rounded bg-bg-panel animate-pulse" />
          <div className="h-11 md:h-9 w-full rounded-lg bg-bg-panel border border-white/10 animate-pulse" />
        </div>
        <div className="h-11 md:h-9 w-full rounded-lg bg-primary/40 border border-blue-500/30 animate-pulse" />

        {stalled && (
          <div
            role="status"
            className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-left space-y-2"
          >
            <div className="flex items-start gap-2 type-small text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" strokeWidth={1.5} />
              <span>
                Authentication is taking longer than expected to load. Check if a browser
                extension or firewall is blocking Clerk, or reload the page.
              </span>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-secondary min-h-11 md:min-h-9 px-3 type-label inline-flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Reload page</span>
            </button>
          </div>
        )}
      </div>
    </AuthCardShell>
  );
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2.5 type-small text-rose-200 flex items-start gap-2 text-left"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" strokeWidth={1.5} />
      <span>{message}</span>
    </div>
  );
}

function CustomSignInForm() {
  const router = useRouter();
  const { signIn, errors, fetchStatus } = useSignIn();

  const [step, setStep] = useState<SignInStep>('credentials');
  const [secondFactorMethod, setSecondFactorMethod] = useState<SecondFactorMethod>('email_code');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isBusy = fetchStatus === 'fetching';
  const hookError = getFieldOrGlobalError(errors);
  const displayError = localError ?? hookError;

  async function finalizeSession() {
    if (!signIn) return;
    const { error } = await signIn.finalize({
      navigate: ({ decorateUrl }) => {
        const destination = decorateUrl('/dashboard');
        if (destination.startsWith('http')) {
          window.location.href = destination;
          return;
        }
        router.push(destination);
      },
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
    }
  }

  async function beginSecondFactor() {
    if (!signIn) return;
    const factors = signIn.supportedSecondFactors ?? [];
    const hasEmailCode = factors.some((f) => f.strategy === 'email_code');
    const hasPhoneCode = factors.some((f) => f.strategy === 'phone_code');
    const hasTotp = factors.some((f) => f.strategy === 'totp');

    if (hasEmailCode || factors.length === 0) {
      setSecondFactorMethod('email_code');
      const { error } = await signIn.mfa.sendEmailCode();
      if (error) {
        setLocalError(extractErrorMessage(error));
        return;
      }
      setStatusNotice(`We sent a verification code to ${email}.`);
    } else if (hasPhoneCode) {
      setSecondFactorMethod('phone_code');
      const { error } = await signIn.mfa.sendPhoneCode();
      if (error) {
        setLocalError(extractErrorMessage(error));
        return;
      }
      setStatusNotice('We sent a verification code to your phone.');
    } else if (hasTotp) {
      setSecondFactorMethod('totp');
      setStatusNotice('Enter the 6-digit code from your authenticator app.');
    } else {
      setSecondFactorMethod('backup_code');
      setStatusNotice('Enter one of your backup codes.');
    }

    setCode('');
    setStep('second-factor');
  }

  async function handleCredentialsSubmit(e: FormEvent) {
    e.preventDefault();
    if (!signIn) return;
    setLocalError(null);
    setStatusNotice(null);

    const { error } = await signIn.password({
      emailAddress: email.trim(),
      password,
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeSession();
      return;
    }

    if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
      await beginSecondFactor();
      return;
    }

    setLocalError('Additional verification is required. Try signing in with Google or resetting your password.');
  }

  async function handleGoogleSignIn() {
    if (!signIn) return;
    setLocalError(null);
    setStatusNotice(null);

    const { error } = await signIn.sso({
      strategy: 'oauth_google',
      redirectUrl: '/dashboard',
      redirectCallbackUrl: '/sso-callback',
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
    }
  }

  async function handleSecondFactorSubmit(e: FormEvent) {
    e.preventDefault();
    if (!signIn) return;
    setLocalError(null);

    const trimmedCode = code.trim();
    const res =
      secondFactorMethod === 'totp'
        ? await signIn.mfa.verifyTOTP({ code: trimmedCode })
        : secondFactorMethod === 'phone_code'
          ? await signIn.mfa.verifyPhoneCode({ code: trimmedCode })
          : secondFactorMethod === 'backup_code'
            ? await signIn.mfa.verifyBackupCode({ code: trimmedCode })
            : await signIn.mfa.verifyEmailCode({ code: trimmedCode });

    if (res.error) {
      setLocalError(extractErrorMessage(res.error));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeSession();
    } else {
      setLocalError('Verification incomplete. Please check the code and try again.');
    }
  }

  async function handleResendSecondFactor() {
    if (!signIn) return;
    setLocalError(null);
    const res =
      secondFactorMethod === 'phone_code'
        ? await signIn.mfa.sendPhoneCode()
        : await signIn.mfa.sendEmailCode();
    if (res.error) {
      setLocalError(extractErrorMessage(res.error));
      return;
    }
    setStatusNotice('Sent a fresh verification code.');
  }

  async function handleResetRequest(e: FormEvent) {
    e.preventDefault();
    if (!signIn) return;
    setLocalError(null);

    const created = await signIn.create({ identifier: email.trim() });
    if (created.error) {
      setLocalError(extractErrorMessage(created.error));
      return;
    }

    const sent = await signIn.resetPasswordEmailCode.sendCode();
    if (sent.error) {
      setLocalError(extractErrorMessage(sent.error));
      return;
    }

    setCode('');
    setStatusNotice(`Sent a password reset code to ${email.trim()}.`);
    setStep('reset-verify');
  }

  async function handleResetVerify(e: FormEvent) {
    e.preventDefault();
    if (!signIn) return;
    setLocalError(null);

    const verified = await signIn.resetPasswordEmailCode.verifyCode({ code: code.trim() });
    if (verified.error) {
      setLocalError(extractErrorMessage(verified.error));
      return;
    }

    if (signIn.status === 'needs_new_password') {
      setNewPassword('');
      setStep('reset-password');
    } else if (signIn.status === 'complete') {
      await finalizeSession();
    }
  }

  async function handleResetSubmitPassword(e: FormEvent) {
    e.preventDefault();
    if (!signIn) return;
    setLocalError(null);

    const submitted = await signIn.resetPasswordEmailCode.submitPassword({
      password: newPassword,
    });
    if (submitted.error) {
      setLocalError(extractErrorMessage(submitted.error));
      return;
    }

    if (signIn.status === 'complete') {
      await finalizeSession();
    } else if (signIn.status === 'needs_second_factor' || signIn.status === 'needs_client_trust') {
      await beginSecondFactor();
    }
  }

  async function resetToCredentials() {
    setLocalError(null);
    setStatusNotice(null);
    setCode('');
    setNewPassword('');
    await signIn?.reset();
    setStep('credentials');
  }

  const headerCopy =
    step === 'second-factor'
      ? {
          heading: 'Verify your identity',
          subtitle: 'Enter the verification code to finish signing in.',
        }
      : step === 'reset-request' || step === 'reset-verify' || step === 'reset-password'
        ? {
            heading: 'Reset your password',
            subtitle: 'Use an email verification code to set a new password.',
          }
        : {
            heading: 'Sign in to Git for Prompts',
            subtitle: 'Open your prompts, repeat tests, and edit history.',
          };

  return (
    <AuthCardShell
      heading={headerCopy.heading}
      subtitle={headerCopy.subtitle}
      footer={
        <p className="type-small text-zinc-400 text-center">
          No account yet?{' '}
          <Link
            href="/sign-up"
            className="text-blue-400 font-medium hover:underline inline-flex items-center min-h-11"
          >
            Create one
          </Link>
        </p>
      }
    >
      <ErrorBanner message={displayError} />
      {statusNotice && !displayError && (
        <p className="rounded-lg border border-white/10 bg-bg-panel px-3 py-2 type-small text-zinc-300 text-left">
          {statusNotice}
        </p>
      )}

      {step === 'credentials' && (
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleGoogleSignIn}
            className="btn-secondary btn-interactive w-full"
          >
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 type-label text-zinc-500">
            <div className="h-px bg-white/10 flex-1" />
            <span>Or email</span>
            <div className="h-px bg-white/10 flex-1" />
          </div>

          <form onSubmit={handleCredentialsSubmit} className="space-y-4">
            <div className="space-y-1.5 text-left">
              <label htmlFor="email" className="type-label text-zinc-300 block">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="developer@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
              />
            </div>

            <div className="space-y-1.5 text-left">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="password" className="type-label text-zinc-300 block">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    setStatusNotice(null);
                    setStep('reset-request');
                  }}
                  className="type-small text-zinc-400 hover:text-zinc-200 underline-offset-4 hover:underline cursor-pointer min-h-11 md:min-h-6"
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
              />
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary btn-interactive w-full"
            >
              {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
              <span>Sign in</span>
            </button>
          </form>
        </>
      )}

      {step === 'second-factor' && (
        <form onSubmit={handleSecondFactorSubmit} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <label htmlFor="code" className="type-label text-zinc-300 block">
              Verification code
            </label>
            <input
              id="code"
              name="code"
              type="text"
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter verification code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 font-mono text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <button type="submit" disabled={isBusy} className="btn-primary btn-interactive w-full">
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
            <span>Verify</span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {(secondFactorMethod === 'email_code' || secondFactorMethod === 'phone_code') && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleResendSecondFactor}
                className="btn-ghost min-h-11 md:min-h-8 px-2 type-small text-zinc-300"
              >
                Resend code
              </button>
            )}
            <button
              type="button"
              disabled={isBusy}
              onClick={resetToCredentials}
              className="btn-ghost min-h-11 md:min-h-8 px-2 type-small text-zinc-400"
            >
              Back to sign in
            </button>
          </div>
        </form>
      )}

      {step === 'reset-request' && (
        <form onSubmit={handleResetRequest} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <label htmlFor="reset-email" className="type-label text-zinc-300 block">
              Email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              autoComplete="email"
              placeholder="developer@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <button type="submit" disabled={isBusy} className="btn-primary btn-interactive w-full">
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
            <span>Send reset code</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={resetToCredentials}
            className="btn-ghost w-full"
          >
            Back to sign in
          </button>
        </form>
      )}

      {step === 'reset-verify' && (
        <form onSubmit={handleResetVerify} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <label htmlFor="reset-code" className="type-label text-zinc-300 block">
              Reset code
            </label>
            <input
              id="reset-code"
              type="text"
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter reset code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 font-mono text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <button type="submit" disabled={isBusy} className="btn-primary btn-interactive w-full">
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
            <span>Verify code</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={resetToCredentials}
            className="btn-ghost w-full"
          >
            Cancel
          </button>
        </form>
      )}

      {step === 'reset-password' && (
        <form onSubmit={handleResetSubmitPassword} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <label htmlFor="new-password" className="type-label text-zinc-300 block">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              required
              autoFocus
              autoComplete="new-password"
              placeholder="Create a strong password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <button type="submit" disabled={isBusy} className="btn-primary btn-interactive w-full">
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
            <span>Save new password</span>
          </button>
        </form>
      )}
    </AuthCardShell>
  );
}

function CustomSignUpForm() {
  const router = useRouter();
  const { signUp, errors, fetchStatus } = useSignUp();

  const [step, setStep] = useState<SignUpStep>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isBusy = fetchStatus === 'fetching';
  const hookError = getFieldOrGlobalError(errors);
  const displayError = localError ?? hookError;

  async function finalizeSession() {
    if (!signUp) return;
    const { error } = await signUp.finalize({
      navigate: ({ decorateUrl }) => {
        const destination = decorateUrl('/dashboard');
        if (destination.startsWith('http')) {
          window.location.href = destination;
          return;
        }
        router.push(destination);
      },
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
    }
  }

  async function handleSignUpSubmit(e: FormEvent) {
    e.preventDefault();
    if (!signUp) return;
    setLocalError(null);
    setStatusNotice(null);

    const { error } = await signUp.password({
      emailAddress: email.trim(),
      password,
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
      return;
    }

    if (signUp.status === 'complete') {
      await finalizeSession();
      return;
    }

    if (signUp.unverifiedFields.includes('email_address')) {
      const sent = await signUp.verifications.sendEmailCode();
      if (sent.error) {
        setLocalError(extractErrorMessage(sent.error));
        return;
      }
      setCode('');
      setStatusNotice(`We sent a verification code to ${email.trim()}.`);
      setStep('verify-email');
      return;
    }

    setLocalError('Additional details are required to finish creating your account.');
  }

  async function handleGoogleSignUp() {
    if (!signUp) return;
    setLocalError(null);
    setStatusNotice(null);

    const { error } = await signUp.sso({
      strategy: 'oauth_google',
      redirectUrl: '/dashboard',
      redirectCallbackUrl: '/sso-callback',
    });
    if (error) {
      setLocalError(extractErrorMessage(error));
    }
  }

  async function handleVerifyEmailSubmit(e: FormEvent) {
    e.preventDefault();
    if (!signUp) return;
    setLocalError(null);

    const verified = await signUp.verifications.verifyEmailCode({ code: code.trim() });
    if (verified.error) {
      setLocalError(extractErrorMessage(verified.error));
      return;
    }

    if (signUp.status === 'complete') {
      await finalizeSession();
    } else {
      setLocalError('Email verified, but account setup could not complete.');
    }
  }

  async function handleResendEmailCode() {
    if (!signUp) return;
    setLocalError(null);
    const sent = await signUp.verifications.sendEmailCode();
    if (sent.error) {
      setLocalError(extractErrorMessage(sent.error));
      return;
    }
    setStatusNotice('Sent a fresh verification code.');
  }

  return (
    <AuthCardShell
      heading={step === 'verify-email' ? 'Verify your email' : 'Create your account'}
      subtitle={
        step === 'verify-email'
          ? 'Enter the code sent to your email to finish signing up.'
          : 'Save prompt versions, run repeat tests, and find what broke.'
      }
      footer={
        <p className="type-small text-zinc-400 text-center">
          Already have an account?{' '}
          <Link
            href="/sign-in"
            className="text-blue-400 font-medium hover:underline inline-flex items-center min-h-11"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <ErrorBanner message={displayError} />
      {statusNotice && !displayError && (
        <p className="rounded-lg border border-white/10 bg-bg-panel px-3 py-2 type-small text-zinc-300 text-left">
          {statusNotice}
        </p>
      )}

      {step === 'form' && (
        <>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleGoogleSignUp}
            className="btn-secondary btn-interactive w-full"
          >
            <GoogleIcon />
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 type-label text-zinc-500">
            <div className="h-px bg-white/10 flex-1" />
            <span>Or email</span>
            <div className="h-px bg-white/10 flex-1" />
          </div>

          <form onSubmit={handleSignUpSubmit} className="space-y-4">
            <div className="space-y-1.5 text-left">
              <label htmlFor="email" className="type-label text-zinc-300 block">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="developer@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
              />
            </div>

            <div className="space-y-1.5 text-left">
              <label htmlFor="password" className="type-label text-zinc-300 block">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
              />
            </div>

            <div id="clerk-captcha" />

            <button
              type="submit"
              disabled={isBusy}
              className="btn-primary btn-interactive w-full"
            >
              {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
              <span>Create account</span>
            </button>
          </form>
        </>
      )}

      {step === 'verify-email' && (
        <form onSubmit={handleVerifyEmailSubmit} className="space-y-4">
          <div className="space-y-1.5 text-left">
            <label htmlFor="code" className="type-label text-zinc-300 block">
              Verification code
            </label>
            <input
              id="code"
              name="code"
              type="text"
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter verification code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full min-h-11 md:min-h-9 rounded-lg border border-white/10 bg-bg-panel px-3 font-mono text-base md:text-sm text-zinc-100 placeholder:text-zinc-500 outline-none focus:border-blue-500/60"
            />
          </div>

          <button type="submit" disabled={isBusy} className="btn-primary btn-interactive w-full">
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />}
            <span>Verify email</span>
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleResendEmailCode}
              className="btn-ghost min-h-11 md:min-h-8 px-2 type-small text-zinc-300"
            >
              Resend code
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={async () => {
                setLocalError(null);
                setStatusNotice(null);
                await signUp?.reset();
                setStep('form');
              }}
              className="btn-ghost min-h-11 md:min-h-8 px-2 type-small text-zinc-400"
            >
              Back
            </button>
          </div>
        </form>
      )}
    </AuthCardShell>
  );
}

export function ClerkAuthPanel({ mode }: ClerkAuthPanelProps) {
  return (
    <div className="w-full">
      <ClerkLoading>
        <AuthLoadingSkeleton mode={mode} />
      </ClerkLoading>
      <ClerkLoaded>
        {mode === 'sign-in' ? <CustomSignInForm /> : <CustomSignUpForm />}
      </ClerkLoaded>
    </div>
  );
}
