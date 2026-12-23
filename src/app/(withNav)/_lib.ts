import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { requireSession } from '@/lib/session';
import { ORG_COOKIE, requireOrg, viewerOf } from '@/server/api/access';
import { withOrgScope } from '@/server/db';

/** The signed-in viewer before a company is required (platform pages, the shell). */
export async function getMaybeViewer() {
   const session = await requireSession();
   const preferred = Number((await cookies()).get(ORG_COOKIE)?.value) || null;
   return viewerOf(session.user, preferred);
}

/**
 * The signed-in viewer inside their active company. Accounts without a company go to the platform
 * page (super-admins) or an explanation page.
 */
export async function getViewer() {
   const viewer = await getMaybeViewer();
   if (viewer.orgId === null) redirect(viewer.isSuperAdmin ? '/platform' : '/no-company');
   return requireOrg(viewer);
}

/** Runs a page's own queries inside the viewer's company scope (Postgres row-level security). */
export function scoped<T>(viewer: { orgId: number }, fn: () => Promise<T>) {
   return withOrgScope(viewer.orgId, fn);
}

/** HR-only pages send everyone else to their own profile. */
export async function requireHr() {
   const viewer = await getViewer();
   if (!viewer.isHr) redirect('/profile');
   return viewer;
}

export function idParam(raw: string) {
   const n = Number(raw);
   if (!Number.isInteger(n) || n <= 0) notFound();
   return n;
}
