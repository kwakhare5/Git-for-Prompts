import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextFetchEvent, NextRequest, NextResponse } from 'next/server';
import { isClerkConfigured } from '@/lib/auth';

const isProtectedRoute = createRouteMatcher(['/dashboard(.*)']);
const isAuthRoute = createRouteMatcher(['/sign-in(.*)', '/sign-up(.*)']);
const isEvaluationRoute = createRouteMatcher(['/api/evals(.*)']);

const clerkHandler = isClerkConfigured()
  ? clerkMiddleware(async (auth, req) => {
      if (isProtectedRoute(req)) {
        await auth.protect();
      }
    })
  : null;

export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  if (isProtectedRoute(req) || isAuthRoute(req) || isEvaluationRoute(req)) {
    if (clerkHandler) {
      return clerkHandler(req, event);
    }
    if (process.env.NODE_ENV === 'production' && isProtectedRoute(req)) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
