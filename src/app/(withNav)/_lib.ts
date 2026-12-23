import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { viewerOf } from '@/server/api/access';

/** The signed-in viewer (HR flag + own employee id). */
export async function getViewer() {
   const session = await requireSession();
   return viewerOf(session.user);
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
