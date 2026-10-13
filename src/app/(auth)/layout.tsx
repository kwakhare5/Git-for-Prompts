import { ClerkProvider } from '@clerk/nextjs';
import Link from 'next/link';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const content = (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-bg-page text-zinc-100 px-4 font-sans selection:bg-blue-500/20 selection:text-blue-200">
      <div className="relative z-10 flex w-full flex-col items-center gap-4 max-w-md my-8">
        <Link
          href="/"
          className="btn-ghost self-start px-1"
        >
          <span aria-hidden="true">←</span>
          <span>Back to home</span>
        </Link>

        {/* Reserve the widget height so Clerk hydration does not shift the card. */}
        <div className="w-full min-h-[26rem]">
          {children}
        </div>
      </div>
    </div>
  );

  return process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? (
    <ClerkProvider>{content}</ClerkProvider>
  ) : (
    content
  );
}
