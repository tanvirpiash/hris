import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { viewerOf } from '@/server/api/access';
import { db } from '@/server/db';
import { payrollRun, payslip } from '@/server/db/schema';
import { payslipPdf } from '@/server/payroll/pdf';
import { loadRules } from '@/server/workforce/data';

export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404 });

/**
 * One payslip as a PDF. HR can open any (drafts included); employees only their own, once the
 * payroll is finalized. Anything else is a 404 so ids can't be probed.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return new Response('Unauthorized', { status: 401 });
   const viewer = await viewerOf(session.user);
   const id = Number((await params).id);
   if (!Number.isInteger(id) || id <= 0) return notFound();

   const [row] = await db
      .select({ slip: payslip, run: payrollRun })
      .from(payslip)
      .innerJoin(payrollRun, eq(payrollRun.id, payslip.runId))
      .where(eq(payslip.id, id))
      .limit(1);
   if (!row) return notFound();
   const own = viewer.employeeId === row.slip.employeeId && row.run.status === 'finalized';
   if (!viewer.isHr && !own) return notFound();

   const rules = await loadRules();
   const pdf = await payslipPdf(row.slip, row.run, { name: 'HRIS', timezone: rules.timezone });
   return new Response(Buffer.from(pdf), {
      headers: {
         'Content-Type': 'application/pdf',
         'Content-Disposition': `inline; filename="payslip-${row.run.month}-${row.slip.employeeCode}.pdf"`,
         'Cache-Control': 'private, no-store',
      },
   });
}
