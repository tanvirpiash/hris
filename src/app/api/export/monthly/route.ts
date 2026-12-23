import { PassThrough, Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { headers } from 'next/headers';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import { localDate } from '@/lib/calendar';
import { DEPARTMENTS, label, LEAVE_STATUSES, values } from '@/lib/options';
import { orgFromCookieHeader, viewerOf } from '@/server/api/access';
import { loadRules } from '@/server/workforce/data';
import { monthlyReport } from '@/server/workforce/report';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const query = z.object({
   month: z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
      .optional()
      .catch(undefined),
   department: z.enum(values(DEPARTMENTS)).optional().catch(undefined),
});

const PERCENT = '0%';

/** HR: one month's attendance and leave as an Excel workbook (same numbers as the Reports page). */
async function handleGET(request: Request) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return new Response('Unauthorized', { status: 401 });
   // HR of the ACTIVE company only; everything below is limited to that company.
   const viewer = await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie')));
   if (viewer.orgId === null || !viewer.isHr) return new Response('Forbidden', { status: 403 });
   const orgId = viewer.orgId;

   const f = query.parse(Object.fromEntries(new URL(request.url).searchParams));
   const rules = await loadRules(orgId);
   const thisMonth = localDate(new Date(), rules.timezone).slice(0, 7);
   const month = f.month ?? thisMonth;
   if (month > thisMonth) return new Response('That month hasn’t started yet.', { status: 400 });

   const report = await monthlyReport({ orgId, month, department: f.department });

   const out = new PassThrough();
   const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true });
   const sheet = (name: string, columns: Partial<ExcelJS.Column>[]) => {
      const ws = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.columns = columns;
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).commit();
      return ws;
   };

   void (async () => {
      const depts = sheet('Departments', [
         { header: 'Department', key: 'department', width: 22 },
         { header: 'Headcount', key: 'headcount', width: 11 },
         { header: 'Present days', key: 'present', width: 13 },
         { header: 'Late', key: 'late', width: 8 },
         { header: 'Absent', key: 'absent', width: 9 },
         { header: 'Leave days', key: 'leaveDays', width: 11 },
         { header: 'Missed check-outs', key: 'missedCheckouts', width: 17 },
         { header: 'Avg hours / day', key: 'avgHours', width: 15 },
         { header: 'Attendance rate', key: 'attendanceRate', width: 15, style: { numFmt: PERCENT } },
      ]);
      for (const d of report.departments) {
         depts.addRow({ ...d, department: label(DEPARTMENTS, d.department) }).commit();
      }
      depts.commit();

      const att = sheet('Attendance', [
         { header: 'Employee ID', key: 'code', width: 12 },
         { header: 'Name', key: 'name', width: 24 },
         { header: 'Department', key: 'department', width: 20 },
         { header: 'Designation', key: 'designation', width: 28 },
         { header: 'Working days', key: 'workingDays', width: 13 },
         { header: 'Present', key: 'present', width: 9 },
         { header: 'Late', key: 'late', width: 8 },
         { header: 'Absent', key: 'absent', width: 9 },
         { header: 'Leave days', key: 'leaveDays', width: 11 },
         { header: 'Hours', key: 'hours', width: 9 },
         { header: 'Avg hours / day', key: 'avgHours', width: 15 },
         { header: 'Missed check-outs', key: 'missedCheckouts', width: 17 },
         { header: 'Attendance rate', key: 'attendanceRate', width: 15, style: { numFmt: PERCENT } },
      ]);
      for (const e of report.employees) {
         att.addRow({ ...e, department: label(DEPARTMENTS, e.department), leaveByType: undefined }).commit();
      }
      att.commit();

      const byType = sheet('Leave by type', [
         { header: 'Employee ID', key: 'code', width: 12 },
         { header: 'Name', key: 'name', width: 24 },
         { header: 'Department', key: 'department', width: 20 },
         ...report.types.map((t) => ({ header: t.name, key: `type${t.id}`, width: 14 })),
         { header: 'Total', key: 'total', width: 9 },
      ]);
      for (const e of report.employees) {
         byType
            .addRow({
               code: e.code,
               name: e.name,
               department: label(DEPARTMENTS, e.department),
               ...Object.fromEntries(report.types.map((t) => [`type${t.id}`, e.leaveByType[t.id] ?? 0])),
               total: e.leaveDays,
            })
            .commit();
      }
      byType.commit();

      const reqs = sheet('Leave requests', [
         { header: 'Employee ID', key: 'code', width: 12 },
         { header: 'Name', key: 'name', width: 24 },
         { header: 'Department', key: 'department', width: 20 },
         { header: 'Type', key: 'type', width: 16 },
         { header: 'From', key: 'startDate', width: 12 },
         { header: 'To', key: 'endDate', width: 12 },
         { header: 'Days', key: 'days', width: 7 },
         { header: 'Half day', key: 'halfDay', width: 9 },
         { header: 'Status', key: 'status', width: 11 },
         { header: 'Reason', key: 'reason', width: 40 },
      ]);
      for (const r of report.requests) {
         reqs
            .addRow({
               code: r.code,
               name: r.name,
               department: label(DEPARTMENTS, r.department),
               type: r.type,
               startDate: r.startDate,
               endDate: r.endDate,
               days: r.days,
               halfDay: r.halfDay ? 'Yes' : '',
               status: label(LEAVE_STATUSES, r.status),
               reason: r.reason,
            })
            .commit();
      }
      reqs.commit();
      await workbook.commit();
   })().catch((err: unknown) => out.destroy(err instanceof Error ? err : new Error(String(err))));

   const filename = `hris-report-${month}${f.department ? `-${f.department}` : ''}.xlsx`;
   return new Response(Readable.toWeb(out) as ReadableStream, {
      headers: {
         'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'Content-Disposition': `attachment; filename="${filename}"`,
         'Cache-Control': 'no-store',
      },
   });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function GET(request: Request) {
   return inRequestScope(request, () => handleGET(request));
}
