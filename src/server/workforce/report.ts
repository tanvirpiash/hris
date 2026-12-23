import 'server-only';
import { and, asc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import { dayStatus, eachDate, isWorkDay, localDate, monthRange, workedHours } from '@/lib/calendar';
import type { DEPARTMENTS } from '@/lib/options';
import { db } from '@/server/db';
import { attendance, employee, leaveRequest, leaveType } from '@/server/db/schema';
import { approvedLeave, loadHolidays, loadRules } from './data';

type Department = (typeof DEPARTMENTS)[number][0];

const round1 = (n: number) => Math.round(n * 10) / 10;

export type MonthlyReport = Awaited<ReturnType<typeof monthlyReport>>;

/**
 * Attendance and leave for a month, per employee and per department. Days after today aren't
 * counted yet, so the current month is "month to date".
 */
export async function monthlyReport({
   orgId,
   month,
   department,
}: {
   /** The company to report on (everything below is limited to it). */
   orgId: number;
   month: string;
   department?: Department;
}) {
   const rules = await loadRules(orgId);
   const today = localDate(new Date(), rules.timezone);
   const { start, end } = monthRange(month);
   const through = end < today ? end : today < start ? null : today;

   const people = await db
      .select({
         id: employee.id,
         code: employee.employeeCode,
         name: sql<string>`${employee.firstName} || ' ' || ${employee.lastName}`,
         designation: employee.designation,
         department: employee.department,
         joiningDate: employee.joiningDate,
      })
      .from(employee)
      .where(
         and(
            eq(employee.organizationId, orgId),
            ne(employee.status, 'resigned'),
            lte(employee.joiningDate, end),
            department ? eq(employee.department, department) : undefined,
         ),
      )
      .orderBy(asc(employee.department), asc(employee.employeeCode));
   const ids = people.map((p) => p.id);

   const [types, holidays, leave, records, requests] = await Promise.all([
      db
         .select({ id: leaveType.id, name: leaveType.name, color: leaveType.color, paid: leaveType.paid })
         .from(leaveType)
         .where(eq(leaveType.organizationId, orgId))
         .orderBy(asc(leaveType.sortOrder)),
      loadHolidays(orgId, start, end),
      approvedLeave(ids.length ? ids : [-1], start, end),
      ids.length
         ? db
              .select()
              .from(attendance)
              .where(
                 and(
                    inArray(attendance.employeeId, ids),
                    gte(attendance.date, start),
                    lte(attendance.date, end),
                 ),
              )
         : Promise.resolve([]),
      ids.length
         ? db
              .select({
                 id: leaveRequest.id,
                 employeeId: leaveRequest.employeeId,
                 leaveTypeId: leaveRequest.leaveTypeId,
                 startDate: leaveRequest.startDate,
                 endDate: leaveRequest.endDate,
                 halfDay: leaveRequest.halfDay,
                 days: leaveRequest.days,
                 status: leaveRequest.status,
                 reason: leaveRequest.reason,
              })
              .from(leaveRequest)
              .where(
                 and(
                    inArray(leaveRequest.employeeId, ids),
                    inArray(leaveRequest.status, ['approved', 'pending']),
                    lte(leaveRequest.startDate, end),
                    gte(leaveRequest.endDate, start),
                 ),
              )
              .orderBy(asc(leaveRequest.startDate))
         : Promise.resolve([]),
   ]);

   const recordOf = new Map(records.map((r) => [`${r.employeeId}:${r.date}`, r]));
   const typeIds = types.map((t) => t.id);

   const employees = people.map((p) => {
      const from = p.joiningDate > start ? p.joiningDate : start;
      const myLeave = leave.get(p.id);
      const leaveByType: Record<number, number> = Object.fromEntries(typeIds.map((t) => [t, 0]));
      let workingDays = 0;
      let present = 0;
      let late = 0;
      let absent = 0;
      let leaveDays = 0;
      let hours = 0;
      let daysWithHours = 0;
      let missedCheckouts = 0;
      if (through) {
         for (const date of eachDate(from, through)) {
            if (!isWorkDay(date, rules, holidays.set)) continue;
            const r = recordOf.get(`${p.id}:${date}`);
            const l = myLeave?.get(date);
            const status = dayStatus({
               date,
               today,
               rules,
               holidays: holidays.set,
               onLeave: !!l && !l.halfDay,
               checkIn: r?.checkIn ?? null,
            });
            // Today only counts once they've checked in (or are on leave): the day isn't over yet.
            if (status === 'today') continue;
            workingDays++;
            if (l) {
               const n = l.halfDay ? 0.5 : 1;
               leaveDays += n;
               leaveByType[l.leaveTypeId] = (leaveByType[l.leaveTypeId] ?? 0) + n;
            }
            if (status === 'present') present++;
            else if (status === 'late') {
               present++;
               late++;
            } else if (status === 'absent') absent++;
            if (r?.checkOut) {
               hours += workedHours(r.checkIn, r.checkOut);
               daysWithHours++;
            } else if (r && date < today) missedCheckouts++;
         }
      }
      const expected = workingDays - leaveDays;
      return {
         ...p,
         workingDays,
         present,
         late,
         absent,
         leaveDays,
         leaveByType,
         hours: round1(hours),
         avgHours: daysWithHours ? round1(hours / daysWithHours) : 0,
         missedCheckouts,
         /** Present days over days they were expected in (working days minus leave). */
         attendanceRate: expected > 0 ? Math.min(1, present / expected) : null,
      };
   });

   const byDept = new Map<string, typeof employees>();
   for (const e of employees) byDept.set(e.department, [...(byDept.get(e.department) ?? []), e]);
   const departments = [...byDept.entries()].map(([dept, list]) => {
      const sum = (f: (e: (typeof employees)[number]) => number) => list.reduce((n, e) => n + f(e), 0);
      const expected = sum((e) => e.workingDays - e.leaveDays);
      const withHours = list.filter((e) => e.avgHours > 0);
      return {
         department: dept as Department,
         headcount: list.length,
         present: sum((e) => e.present),
         late: sum((e) => e.late),
         absent: sum((e) => e.absent),
         leaveDays: sum((e) => e.leaveDays),
         missedCheckouts: sum((e) => e.missedCheckouts),
         avgHours: withHours.length
            ? round1(withHours.reduce((n, e) => n + e.avgHours, 0) / withHours.length)
            : 0,
         attendanceRate: expected > 0 ? Math.min(1, sum((e) => e.present) / expected) : null,
      };
   });

   const nameOf = new Map(people.map((p) => [p.id, p]));
   const typeOf = new Map(types.map((t) => [t.id, t]));
   return {
      month,
      start,
      end,
      through,
      types,
      employees,
      departments,
      requests: requests.map((r) => ({
         ...r,
         code: nameOf.get(r.employeeId)?.code ?? '',
         name: nameOf.get(r.employeeId)?.name ?? '',
         department: nameOf.get(r.employeeId)?.department ?? null,
         type: typeOf.get(r.leaveTypeId)?.name ?? '',
      })),
   };
}
