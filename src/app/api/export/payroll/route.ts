import { PassThrough, Readable } from 'node:stream';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import { DEPARTMENTS, label } from '@/lib/options';
import { orgFromCookieHeader, requireOrg, viewerOf } from '@/server/api/access';
import { db } from '@/server/db';
import { payrollRun, payslip } from '@/server/db/schema';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const NUM = '#,##0';
const amountOf = (lines: { label: string; amount: number }[], l: string) =>
   lines.find((x) => x.label === l)?.amount ?? 0;

/** HR: a month's payroll as Excel (one row per payslip, plus a summary sheet). */
async function handleGET(request: Request) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return new Response('Unauthorized', { status: 401 });
   let viewer;
   try {
      viewer = requireOrg(await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie'))));
   } catch (err) {
      if (err instanceof TRPCError) return new Response('Forbidden', { status: 403 });
      throw err;
   }
   if (!viewer.isHr) return new Response('Forbidden', { status: 403 });

   const month = new URL(request.url).searchParams.get('month') ?? '';
   if (!MONTH.test(month)) return new Response('Pick a month (YYYY-MM)', { status: 400 });
   // The viewer's company's run for that month (every company has its own "2026-12").
   const [run] = await db
      .select()
      .from(payrollRun)
      .where(and(eq(payrollRun.organizationId, viewer.orgId), eq(payrollRun.month, month)))
      .limit(1);
   if (!run) return new Response('No payroll for that month', { status: 404 });
   const slips = await db
      .select()
      .from(payslip)
      .where(eq(payslip.runId, run.id))
      .orderBy(asc(payslip.department), asc(payslip.employeeCode));

   // Every earnings / deduction label used by anyone, in first-seen order, becomes a column.
   const earningLabels = [...new Set(slips.flatMap((s) => s.earnings.map((l) => l.label)))];
   const deductionLabels = [...new Set(slips.flatMap((s) => s.deductions.map((l) => l.label)))];

   const out = new PassThrough();
   const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true });
   void (async () => {
      const ws = workbook.addWorksheet('Payroll', { views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }] });
      const money = (key: string, header: string) => ({ header, key, width: 14, style: { numFmt: NUM } });
      ws.columns = [
         { header: 'Employee ID', key: 'code', width: 12 },
         { header: 'Name', key: 'name', width: 24 },
         { header: 'Department', key: 'department', width: 20 },
         { header: 'Designation', key: 'designation', width: 26 },
         { header: 'Working days', key: 'workingDays', width: 12 },
         { header: 'Present', key: 'present', width: 9 },
         { header: 'Unpaid leave', key: 'unpaid', width: 12 },
         { header: 'Absent', key: 'absent', width: 9 },
         { header: 'Late', key: 'late', width: 8 },
         money('dayRate', 'Day rate'),
         ...earningLabels.map((l, i) => money(`e${i}`, l)),
         money('bonus', 'Bonus'),
         money('gross', 'Gross'),
         ...deductionLabels.map((l, i) => money(`d${i}`, l)),
         money('otherDeduction', 'Other deduction'),
         money('totalDeductions', 'Total deductions'),
         money('net', 'Net pay'),
         { header: 'Note', key: 'note', width: 30 },
      ];
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).commit();
      const total: Record<string, number> = {};
      const add = (k: string, v: number) => (total[k] = (total[k] ?? 0) + v);
      for (const s of slips) {
         const row: Record<string, string | number | null> = {
            code: s.employeeCode,
            name: s.name,
            department: label(DEPARTMENTS, s.department),
            designation: s.designation,
            workingDays: s.workingDays,
            present: s.presentDays,
            unpaid: s.unpaidLeaveDays,
            absent: s.absentDays,
            late: s.lateCount,
            dayRate: s.dayRate,
            bonus: s.bonus,
            gross: s.gross,
            otherDeduction: s.otherDeduction,
            totalDeductions: s.totalDeductions,
            net: s.net,
            note: s.adjustmentNote,
         };
         earningLabels.forEach((l, i) => (row[`e${i}`] = amountOf(s.earnings, l)));
         deductionLabels.forEach((l, i) => (row[`d${i}`] = amountOf(s.deductions, l)));
         for (const k of [
            'bonus',
            'gross',
            'otherDeduction',
            'totalDeductions',
            'net',
            ...earningLabels.map((_, i) => `e${i}`),
            ...deductionLabels.map((_, i) => `d${i}`),
         ])
            add(k, Number(row[k] ?? 0));
         ws.addRow(row).commit();
      }
      const totals = ws.addRow({ code: 'Total', name: `${slips.length} employees`, ...total });
      totals.font = { bold: true };
      totals.commit();
      ws.commit();

      const sum = workbook.addWorksheet('Summary');
      sum.columns = [
         { header: 'Item', key: 'k', width: 22 },
         { header: 'Value', key: 'v', width: 22, style: { numFmt: NUM } },
      ];
      sum.getRow(1).font = { bold: true };
      sum.getRow(1).commit();
      const rows: [string, string | number][] = [
         ['Month', month],
         ['Status', run.status === 'finalized' ? 'Finalized' : 'Draft'],
         [
            'Finalized at',
            run.finalizedAt ? run.finalizedAt.toISOString().slice(0, 16).replace('T', ' ') : '-',
         ],
         ['Employees', slips.length],
         ['Total gross', total.gross ?? 0],
         ['Total deductions', total.totalDeductions ?? 0],
         ['Total net', total.net ?? 0],
      ];
      for (const [k, v] of rows) sum.addRow({ k, v }).commit();
      sum.commit();
      await workbook.commit();
   })().catch((err: unknown) => out.destroy(err instanceof Error ? err : new Error(String(err))));

   return new Response(Readable.toWeb(out) as ReadableStream, {
      headers: {
         'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'Content-Disposition': `attachment; filename="payroll-${month}${run.status === 'draft' ? '-draft' : ''}.xlsx"`,
         'Cache-Control': 'no-store',
      },
   });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function GET(request: Request) {
   return inRequestScope(request, () => handleGET(request));
}
