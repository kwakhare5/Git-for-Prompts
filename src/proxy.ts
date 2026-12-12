import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextFetchEvent, NextRequest, NextResponse } from 'next/server';

const isProtectedRoute = createRouteMatcher(['/dashboard(.*)']);
const isAuthRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)', '/sso-callback(.*)']);
const isEvaluationRoute = createRouteMatcher(['/api/evals(.*)']);

const hasClerkKeys = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY
);

const clerkHandler = hasClerkKeys
  ? clerkMiddleware(async (auth, req) => {
      if (isProtectedRoute(req)) {
        await auth.protect();
      }
    })
  : null;

export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const pathname = req.nextUrl.pathname;

  if (isProtectedRoute(req) || isAuthRoute(req) || isEvaluationRoute(req)) {
    if (clerkHandler) {
      return clerkHandler(req, event);
    }
    if (process.env.NODE_ENV === 'production' && isProtectedRoute(req)) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
  }

  const res = NextResponse.next();
  if (pathname === '/') {
    res.headers.set('Vary', 'Accept, Accept-Encoding');
  }
  return res;
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
