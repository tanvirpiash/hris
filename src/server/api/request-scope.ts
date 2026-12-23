import 'server-only';
import { auth } from '@/lib/auth';
import { withOrgScope } from '@/server/db';
import { orgFromCookieHeader, viewerOf } from './access';

/**
 * Runs a route handler inside the caller's company scope (row-level security), like tRPC's
 * viewerProcedure does. Without a session or a company, the handler runs unscoped and refuses the
 * request itself (401 / 403), as before.
 */
export async function inRequestScope(request: Request, handler: () => Promise<Response>) {
   const session = await auth.api.getSession({ headers: request.headers });
   if (!session) return handler();
   const viewer = await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie')));
   return viewer.orgId === null ? handler() : withOrgScope(viewer.orgId, handler);
}
