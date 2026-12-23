import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import { eq } from 'drizzle-orm';
import { orgFromCookieHeader, viewerOf } from '@/server/api/access';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { readStored } from '@/server/lib/storage';

/** Serves an employee's file to that employee and to HR only (IDs and certificates are private). */
async function handleGET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
   const session = await auth.api.getSession({ headers: req.headers });
   if (!session) return new Response('Unauthorized', { status: 401 });

   const key = (await params).path.map(decodeURIComponent).join('/');
   const owner = /^employees\/(\d+)\//.exec(key)?.[1];
   if (!owner) return new Response('Not found', { status: 404 });
   // The owner themself, or HR of the owner's company (the ACTIVE one). Another company's file is
   // "not found": we don't reveal that it exists.
   const viewer = await viewerOf(session.user, orgFromCookieHeader(req.headers.get('cookie')));
   const [target] = await db
      .select({ orgId: employee.organizationId })
      .from(employee)
      .where(eq(employee.id, Number(owner)))
      .limit(1);
   if (viewer.orgId === null || target?.orgId !== viewer.orgId)
      return new Response('Not found', { status: 404 });
   if (!viewer.isHr && viewer.employeeId !== Number(owner)) return new Response('Forbidden', { status: 403 });

   const file = await readStored(key);
   if (!file) return new Response('Not found', { status: 404 });

   const name = key
      .split('/')
      .pop()!
      .replace(/^\d+-[0-9a-f]{8}-/, '');
   const download = new URL(req.url).searchParams.has('download');
   const headers: Record<string, string> = {
      'Content-Type': file.contentType,
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name}"`,
   };
   if (file.size !== undefined) headers['Content-Length'] = String(file.size);
   return new Response(file.stream, { headers });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function GET(req: Request, context: { params: Promise<{ path: string[] }> }) {
   return inRequestScope(req, () => handleGET(req, context));
}
