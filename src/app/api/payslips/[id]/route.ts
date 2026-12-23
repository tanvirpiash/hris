import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import { orgFromCookieHeader, requireOrg, viewerOf } from '@/server/api/access';
import { db } from '@/server/db';
import { payrollRun, payslip } from '@/server/db/schema';
import { payslipPdf } from '@/server/payroll/pdf';
import { loadRules } from '@/server/workforce/data';

export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404 });

/**
 * One payslip as a PDF, from the viewer's active company only. HR can open any of that company's
 * (drafts included); employees only their own, once the payroll is finalized. Anything else is a
 * 404 so ids can't be probed across companies.
 */
async function handleGET(request: Request, { params }: { params: Promise<{ id: string }> }) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return new Response('Unauthorized', { status: 401 });
   let viewer;
   try {
      viewer = requireOrg(await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie'))));
   } catch (err) {
      if (err instanceof TRPCError) return new Response('Forbidden', { status: 403 });
      throw err;
   }
   const id = Number((await params).id);
   if (!Number.isInteger(id) || id <= 0) return notFound();

   const [row] = await db
      .select({ slip: payslip, run: payrollRun })
      .from(payslip)
      .innerJoin(payrollRun, eq(payrollRun.id, payslip.runId))
      .where(and(eq(payslip.id, id), eq(payrollRun.organizationId, viewer.orgId)))
      .limit(1);
   if (!row) return notFound();
   const own = viewer.employeeId === row.slip.employeeId && row.run.status === 'finalized';
   if (!viewer.isHr && !own) return notFound();

   const rules = await loadRules(viewer.orgId);
   const pdf = await payslipPdf(row.slip, row.run, { name: viewer.orgName, timezone: rules.timezone });
   return new Response(Buffer.from(pdf), {
      headers: {
         'Content-Type': 'application/pdf',
         'Content-Disposition': `inline; filename="payslip-${row.run.month}-${row.slip.employeeCode}.pdf"`,
         'Cache-Control': 'private, no-store',
      },
   });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
   return inRequestScope(request, () => handleGET(request, context));
}
