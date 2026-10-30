import { ClerkProvider } from '@clerk/nextjs';
import Link from 'next/link';
import { preconnect } from 'react-dom';

function resolveClerkOrigin(publishableKey: string | undefined): string | null {
  if (!publishableKey) return null;
  const parts = publishableKey.split('_');
  if (parts.length < 3) return null;
  try {
    const decoded = Buffer.from(parts.slice(2).join('_'), 'base64')
      .toString('utf8')
      .replace(/\$+$/, '')
      .trim();
    if (!decoded || !decoded.includes('.')) return null;
    return `https://${decoded}`;
  } catch {
    return null;
  }
}

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const clerkOrigin = resolveClerkOrigin(publishableKey);
  if (clerkOrigin) {
    preconnect(clerkOrigin, { crossOrigin: 'anonymous' });
  }

  const content = (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg-page text-zinc-100 px-4 font-sans selection:bg-blue-500/20 selection:text-blue-200">
      <div className="relative z-10 flex w-full flex-col items-center gap-4 max-w-md my-8">
        <Link
          href="/"
          className="btn-ghost self-start px-2"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back to home</span>
        </Link>

        <div className="w-full min-h-[26rem]">
          {children}
        </div>
      </div>
    </div>
  );

  return publishableKey ? (
    <ClerkProvider>{content}</ClerkProvider>
  ) : (
    content
  );
}
