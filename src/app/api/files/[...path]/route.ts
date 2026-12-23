import { auth } from '@/lib/auth';
import { viewerOf } from '@/server/api/access';
import { readStored } from '@/server/lib/storage';

/** Serves an employee's file to that employee and to HR only (IDs and certificates are private). */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
   const session = await auth.api.getSession({ headers: req.headers });
   if (!session) return new Response('Unauthorized', { status: 401 });

   const key = (await params).path.map(decodeURIComponent).join('/');
   const owner = /^employees\/(\d+)\//.exec(key)?.[1];
   if (!owner) return new Response('Not found', { status: 404 });
   const viewer = await viewerOf(session.user);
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
