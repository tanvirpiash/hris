'use server';

import { cookies, headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { ORG_COOKIE, viewerOf } from '@/server/api/access';

/**
 * Makes `orgId` the active company. Only works for companies the signed-in account belongs to;
 * the cookie is re-checked against membership on every request anyway.
 */
export async function switchCompany(orgId: number): Promise<{ ok: true } | { ok: false; error: string }> {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return { ok: false, error: 'Please sign in again.' };
   const viewer = await viewerOf(session.user, orgId);
   if (viewer.orgId !== orgId) return { ok: false, error: 'You’re not a member of that company.' };
   (await cookies()).set(ORG_COOKIE, String(orgId), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
   });
   return { ok: true };
}
