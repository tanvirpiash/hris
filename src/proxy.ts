import { getSessionCookie } from 'better-auth/cookies';
import { type NextRequest, NextResponse } from 'next/server';

/**
 * Optimistic auth gate (cookie presence only). Real authorization happens in
 * tRPC procedures and server components via `auth.api.getSession`.
 * Never redirect *away* from /sign-in here: a stale cookie (expired/revoked session)
 * would bounce between /sign-in and / forever. The sign-in page checks the real session.
 */
export function proxy(request: NextRequest) {
   const hasSession = Boolean(getSessionCookie(request));
   const isSignIn = request.nextUrl.pathname.startsWith('/sign-in');

   if (!hasSession && !isSignIn) {
      const url = new URL('/sign-in', request.url);
      url.searchParams.set('callbackUrl', request.nextUrl.pathname + request.nextUrl.search);
      return NextResponse.redirect(url);
   }
   return NextResponse.next();
}

export const config = {
   // everything except API routes, Next internals and static files
   matcher: [
      '/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|gif|webp|ico)$).*)',
   ],
};
