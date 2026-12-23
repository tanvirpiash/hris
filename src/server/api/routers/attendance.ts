import { TRPCError } from '@trpc/server';
import { and, asc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
   type DayStatus,
   dayStatus,
   eachDate,
   isLate,
   localDate,
   monthRange,
   workedHours,
} from '@/lib/calendar';
import { fileUrl } from '@/lib/files';
import { DEPARTMENTS, values } from '@/lib/options';
import { db } from '@/server/db';
import { attendance, employee, leaveType } from '@/server/db/schema';
import { approvedLeave, fillDemoAttendance, loadHolidays, loadRules } from '@/server/workforce/data';
import { assertCanSeeWork, inOrg, ownEmployeeId } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const isoDate = z.iso.date();
const month = z.string().regex(/^\d{4}-\d{2}$/);
const fullName = sql<string>`${employee.firstName} || ' ' || ${employee.lastName}`;

export const attendanceRouter = createTRPCRouter({
   /** The viewer's own day: status, times and what they can do next. */
   today: viewerProcedure.query(async ({ ctx }) => {
      const me = ownEmployeeId(ctx.viewer);
      const rules = await loadRules(ctx.viewer.orgId);
      const now = new Date();
      const today = localDate(now, rules.timezone);
      const [record] = await db
         .select()
         .from(attendance)
         .where(and(eq(attendance.employeeId, me), eq(attendance.date, today)))
         .limit(1);
      const holidays = await loadHolidays(ctx.viewer.orgId, today, today);
      const leave = (await approvedLeave([me], today, today)).get(me)?.get(today);
      const status = dayStatus({
         date: today,
         today,
         rules,
         holidays: holidays.set,
         onLeave: !!leave && !leave.halfDay,
         checkIn: record?.checkIn ?? null,
      });
      return {
         date: today,
         status,
         holidayName: holidays.byDate.get(today) ?? null,
         checkIn: record?.checkIn ?? null,
         checkOut: record?.checkOut ?? null,
         hours: record ? workedHours(record.checkIn, record.checkOut, now) : 0,
         rules,
      };
   }),

   checkIn: viewerProcedure.mutation(async ({ ctx }) => {
      const me = ownEmployeeId(ctx.viewer);
      const rules = await loadRules(ctx.viewer.orgId);
      const now = new Date();
      const today = localDate(now, rules.timezone);
      const [row] = await db
         .insert(attendance)
         .values({ employeeId: me, date: today, checkIn: now })
         .onConflictDoNothing()
         .returning();
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'You have already checked in today.' });
      return { checkIn: row.checkIn, late: isLate(row.checkIn, rules) };
   }),

   checkOut: viewerProcedure.mutation(async ({ ctx }) => {
      const me = ownEmployeeId(ctx.viewer);
      const rules = await loadRules(ctx.viewer.orgId);
      const now = new Date();
      const today = localDate(now, rules.timezone);
      const [row] = await db
         .update(attendance)
         .set({ checkOut: now })
         .where(
            and(
               eq(attendance.employeeId, me),
               eq(attendance.date, today),
               sql`${attendance.checkOut} is null`,
            ),
         )
         .returning();
      if (!row)
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Check in first (or you have already checked out).',
         });
      return { checkOut: row.checkOut, hours: workedHours(row.checkIn, row.checkOut) };
   }),

   /** One employee's month as a calendar: a status per day plus totals. */
   month: viewerProcedure
      .input(z.object({ employeeId: z.number().int().positive(), month }))
      .query(async ({ ctx, input }) => {
         await assertCanSeeWork(ctx.viewer, input.employeeId);
         const rules = await loadRules(ctx.viewer.orgId);
         const now = new Date();
         const today = localDate(now, rules.timezone);
         if (input.month === today.slice(0, 7)) await fillDemoAttendance(ctx.viewer.orgId, now);
         const { start, end } = monthRange(input.month);
         const [records, holidays, leave, types] = await Promise.all([
            db
               .select()
               .from(attendance)
               .where(
                  and(
                     eq(attendance.employeeId, input.employeeId),
                     gte(attendance.date, start),
                     lte(attendance.date, end),
                  ),
               ),
            loadHolidays(ctx.viewer.orgId, start, end),
            approvedLeave([input.employeeId], start, end),
            db
               .select({ id: leaveType.id, name: leaveType.name, color: leaveType.color })
               .from(leaveType)
               .where(eq(leaveType.organizationId, ctx.viewer.orgId)),
         ]);
         const byDate = new Map(records.map((r) => [r.date, r]));
         const myLeave = leave.get(input.employeeId);
         const typeById = new Map(types.map((t) => [t.id, t]));

         const days = [...eachDate(start, end)].map((date) => {
            const r = byDate.get(date);
            const l = myLeave?.get(date);
            const status = dayStatus({
               date,
               today,
               rules,
               holidays: holidays.set,
               onLeave: !!l && !l.halfDay,
               checkIn: r?.checkIn ?? null,
            });
            return {
               date,
               status,
               checkIn: r?.checkIn ?? null,
               checkOut: r?.checkOut ?? null,
               hours: r ? Math.round(workedHours(r.checkIn, r.checkOut, now) * 10) / 10 : 0,
               holidayName: holidays.byDate.get(date) ?? null,
               leave: l ? { ...typeById.get(l.leaveTypeId)!, halfDay: l.halfDay } : null,
            };
         });
         const count = (s: DayStatus) => days.filter((d) => d.status === s).length;
         const worked = days.filter((d) => d.checkIn && d.checkOut);
         return {
            days,
            summary: {
               present: count('present') + count('late'),
               late: count('late'),
               absent: count('absent'),
               leave: count('leave'),
               holidays: count('holiday'),
               avgHours: worked.length
                  ? Math.round((worked.reduce((n, d) => n + d.hours, 0) / worked.length) * 10) / 10
                  : 0,
            },
            rules,
         };
      }),

   /**
    * Who is in on a given day: the whole company for HR, the viewer's direct reports for managers.
    * Everyone on the day gets a status (present, late, on leave, absent, not in yet, …).
    */
   daily: viewerProcedure
      .input(
         z.object({
            date: isoDate,
            department: z.enum(values(DEPARTMENTS)).optional(),
         }),
      )
      .query(async ({ ctx, input }) => {
         const rules = await loadRules(ctx.viewer.orgId);
         const now = new Date();
         const today = localDate(now, rules.timezone);
         if (input.date === today) await fillDemoAttendance(ctx.viewer.orgId, now);
         const people = await db
            .select({
               id: employee.id,
               name: fullName,
               designation: employee.designation,
               department: employee.department,
               photoKey: employee.photoKey,
            })
            .from(employee)
            .where(
               and(
                  inOrg(ctx.viewer),
                  eq(employee.status, 'active'),
                  ctx.viewer.isHr ? undefined : eq(employee.managerId, ctx.viewer.employeeId ?? -1),
                  input.department ? eq(employee.department, input.department) : undefined,
               ),
            )
            .orderBy(asc(fullName));
         const ids = people.map((p) => p.id);
         const [records, holidays, leave, types] = await Promise.all([
            ids.length
               ? db
                    .select()
                    .from(attendance)
                    .where(and(eq(attendance.date, input.date), inArray(attendance.employeeId, ids)))
               : Promise.resolve([]),
            loadHolidays(ctx.viewer.orgId, input.date, input.date),
            approvedLeave(ids.length ? ids : [-1], input.date, input.date),
            db
               .select({ id: leaveType.id, name: leaveType.name, color: leaveType.color })
               .from(leaveType)
               .where(eq(leaveType.organizationId, ctx.viewer.orgId)),
         ]);
         const byEmployee = new Map(records.map((r) => [r.employeeId, r]));
         const typeById = new Map(types.map((t) => [t.id, t]));
         const rows = people.map((p) => {
            const r = byEmployee.get(p.id);
            const l = leave.get(p.id)?.get(input.date);
            return {
               ...p,
               photoUrl: p.photoKey ? fileUrl(p.photoKey) : null,
               status: dayStatus({
                  date: input.date,
                  today,
                  rules,
                  holidays: holidays.set,
                  onLeave: !!l && !l.halfDay,
                  checkIn: r?.checkIn ?? null,
               }),
               checkIn: r?.checkIn ?? null,
               checkOut: r?.checkOut ?? null,
               hours: r ? Math.round(workedHours(r.checkIn, r.checkOut, now) * 10) / 10 : 0,
               leave: l ? { ...typeById.get(l.leaveTypeId)!, halfDay: l.halfDay } : null,
            };
         });
         const count = (s: DayStatus) => rows.filter((r) => r.status === s).length;
         return {
            date: input.date,
            scope: ctx.viewer.isHr ? ('company' as const) : ('team' as const),
            holidayName: holidays.byDate.get(input.date) ?? null,
            rows,
            summary: {
               total: rows.length,
               present: count('present'),
               late: count('late'),
               leave: count('leave'),
               absent: count('absent'),
               notIn: count('today'),
            },
            rules,
         };
      }),
});
