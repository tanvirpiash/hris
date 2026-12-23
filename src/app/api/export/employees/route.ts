import { PassThrough, Readable } from 'node:stream';
import { asc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import ExcelJS from 'exceljs';
import { headers } from 'next/headers';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { inRequestScope } from '@/server/api/request-scope';
import {
   DEPARTMENTS,
   EMPLOYEE_STATUSES,
   EMPLOYMENT_TYPES,
   label,
   values,
   WORK_LOCATIONS,
} from '@/lib/options';
import { orgFromCookieHeader, viewerOf } from '@/server/api/access';
import { directoryWhere } from '@/server/api/routers/employee';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const query = z.object({
   q: z.string().trim().max(100).catch('').default(''),
   department: z.enum(values(DEPARTMENTS)).optional().catch(undefined),
   workLocation: z.enum(values(WORK_LOCATIONS)).optional().catch(undefined),
   employmentType: z.enum(values(EMPLOYMENT_TYPES)).optional().catch(undefined),
   status: z.enum(values(EMPLOYEE_STATUSES)).optional().catch(undefined),
});

/** HR: the filtered directory as an Excel file (same filters as the page). */
async function handleGET(request: Request) {
   const session = await auth.api.getSession({ headers: await headers() });
   if (!session) return new Response('Unauthorized', { status: 401 });
   // HR of the ACTIVE company only; everything below is limited to that company.
   const viewer = await viewerOf(session.user, orgFromCookieHeader(request.headers.get('cookie')));
   if (viewer.orgId === null || !viewer.isHr) return new Response('Forbidden', { status: 403 });
   const orgId = viewer.orgId;

   const f = query.parse(Object.fromEntries(new URL(request.url).searchParams));
   const manager = alias(employee, 'manager');
   const rows = await db
      .select({
         employeeCode: employee.employeeCode,
         firstName: employee.firstName,
         lastName: employee.lastName,
         designation: employee.designation,
         department: employee.department,
         section: employee.section,
         workLocation: employee.workLocation,
         employmentType: employee.employmentType,
         status: employee.status,
         joiningDate: employee.joiningDate,
         officialEmail: employee.officialEmail,
         phone: employee.phone,
         manager: sql<string | null>`${manager.firstName} || ' ' || ${manager.lastName}`,
      })
      .from(employee)
      .leftJoin(manager, eq(manager.id, employee.managerId))
      .where(
         directoryWhere(orgId, {
            page: 1,
            pageSize: 24,
            sort: 'name',
            sortDir: 'asc',
            search: f.q,
            department: f.department,
            workLocation: f.workLocation,
            employmentType: f.employmentType,
            status: f.status,
         }),
      )
      .orderBy(asc(employee.employeeCode));

   const out = new PassThrough();
   const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: out, useStyles: true });
   const ws = workbook.addWorksheet('Employees', { views: [{ state: 'frozen', ySplit: 1 }] });
   ws.columns = [
      { header: 'Employee ID', key: 'employeeCode', width: 12 },
      { header: 'First name', key: 'firstName', width: 14 },
      { header: 'Last name', key: 'lastName', width: 14 },
      { header: 'Designation', key: 'designation', width: 28 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Section', key: 'section', width: 14 },
      { header: 'Location', key: 'workLocation', width: 12 },
      { header: 'Type', key: 'employmentType', width: 12 },
      { header: 'Status', key: 'status', width: 10 },
      { header: 'Joined', key: 'joiningDate', width: 12 },
      { header: 'Official email', key: 'officialEmail', width: 32 },
      { header: 'Phone', key: 'phone', width: 18 },
      { header: 'Reports to', key: 'manager', width: 22 },
   ];
   ws.getRow(1).font = { bold: true };
   ws.getRow(1).commit();
   void (async () => {
      for (const r of rows) {
         ws.addRow({
            ...r,
            department: label(DEPARTMENTS, r.department),
            workLocation: label(WORK_LOCATIONS, r.workLocation),
            employmentType: label(EMPLOYMENT_TYPES, r.employmentType),
            status: label(EMPLOYEE_STATUSES, r.status),
         }).commit();
      }
      ws.commit();
      await workbook.commit();
   })().catch((err: unknown) => out.destroy(err instanceof Error ? err : new Error(String(err))));

   const stamp = new Date().toISOString().slice(0, 10);
   return new Response(Readable.toWeb(out) as ReadableStream, {
      headers: {
         'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'Content-Disposition': `attachment; filename="employees-${stamp}.xlsx"`,
         'Cache-Control': 'no-store',
      },
   });
}

/** Runs inside the caller's company scope: Postgres row-level security applies to every query. */
export async function GET(request: Request) {
   return inRequestScope(request, () => handleGET(request));
}
