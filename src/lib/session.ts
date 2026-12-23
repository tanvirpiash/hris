import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { auth } from './auth';

/** Current session for server components / route handlers (deduped per request). */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** Like getSession but redirects to /sign-in when signed out. */
export async function requireSession() {
   const session = await getSession();
   if (!session) redirect('/sign-in');
   return session;
}
