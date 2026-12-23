import 'server-only';
import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';
import { localDate, type Rules } from '@/lib/calendar';
import { DEFAULT_RULES, plannedDay } from './plan';

export { DEFAULT_RULES, plannedDay };
import { db } from '@/server/db';
import { attendance, employee, holiday, leaveRequest, orgSetting, organization } from '@/server/db/schema';

/** A company's work rules (defaults until HR saves its own). */
export async function loadRules(orgId: number): Promise<Rules> {
   const [row] = await db.select().from(orgSetting).where(eq(orgSetting.organizationId, orgId)).limit(1);
   return row
      ? {
           workDays: row.workDays,
           officeStart: row.officeStart,
           officeEnd: row.officeEnd,
           graceMinutes: row.graceMinutes,
           fullDayHours: row.fullDayHours,
           timezone: row.timezone,
        }
      : DEFAULT_RULES;
}

/** A company's holidays between two dates. */
export async function loadHolidays(orgId: number, from: string, to: string) {
   const rows = await db
      .select({ date: holiday.date, name: holiday.name })
      .from(holiday)
      .where(and(eq(holiday.organizationId, orgId), gte(holiday.date, from), lte(holiday.date, to)));
   return { set: new Set(rows.map((r) => r.date)), byDate: new Map(rows.map((r) => [r.date, r.name])) };
}

/**
 * Approved leave per employee and date within a range (half days included). Callers pass ids they
 * have already scoped to one company.
 */
export async function approvedLeave(employeeIds: number[], from: string, to: string) {
   if (!employeeIds.length) return new Map<number, Map<string, { leaveTypeId: number; halfDay: boolean }>>();
   const rows = await db
      .select({
         employeeId: leaveRequest.employeeId,
         leaveTypeId: leaveRequest.leaveTypeId,
         startDate: leaveRequest.startDate,
         endDate: leaveRequest.endDate,
         halfDay: leaveRequest.halfDay,
      })
      .from(leaveRequest)
      .where(
         and(
            eq(leaveRequest.status, 'approved'),
            lte(leaveRequest.startDate, to),
            gte(leaveRequest.endDate, from),
            inArray(leaveRequest.employeeId, employeeIds),
         ),
      );
   const map = new Map<number, Map<string, { leaveTypeId: number; halfDay: boolean }>>();
   for (const r of rows) {
      const days = map.get(r.employeeId) ?? new Map();
      for (let d = r.startDate; d <= r.endDate;) {
         if (d >= from && d <= to) days.set(d, { leaveTypeId: r.leaveTypeId, halfDay: r.halfDay });
         const next = new Date(`${d}T00:00:00Z`);
         next.setUTCDate(next.getUTCDate() + 1);
         d = next.toISOString().slice(0, 10);
      }
      map.set(r.employeeId, days);
   }
   return map;
}

/**
 * Fills in TODAY's demo check-ins / check-outs whose planned time has passed, for employees
 * without a sign-in account (people with an account check in themselves). Cheap and idempotent:
 * called when attendance is viewed, so the demo company "arrives at work" during the day.
 * Only ever touches the DEMO company: real companies never get generated attendance.
 */
export async function fillDemoAttendance(orgId: number, now = new Date()) {
   if (process.env.DEMO_MODE === 'off') return;
   const [org] = await db
      .select({ isDemo: organization.isDemo })
      .from(organization)
      .where(eq(organization.id, orgId))
      .limit(1);
   if (!org?.isDemo) return;
   const rules = await loadRules(orgId);
   const today = localDate(now, rules.timezone);
   const holidays = await loadHolidays(orgId, today, today);
   if (holidays.set.has(today) || !rules.workDays.includes(new Date(`${today}T00:00:00Z`).getUTCDay()))
      return;

   const people = await db
      .select({ id: employee.id })
      .from(employee)
      .where(and(eq(employee.organizationId, orgId), eq(employee.status, 'active'), isNull(employee.userId)));
   const ids = people.map((p) => p.id);
   if (!ids.length) return;
   const leave = await approvedLeave(ids, today, today);
   const existing = new Map(
      (
         await db
            .select()
            .from(attendance)
            .where(and(eq(attendance.date, today), inArray(attendance.employeeId, ids)))
      ).map((a) => [a.employeeId, a]),
   );

   const inserts: (typeof attendance.$inferInsert)[] = [];
   for (const p of people) {
      if (leave.get(p.id)?.has(today)) continue;
      const plan = plannedDay(p.id, today, rules);
      if (!plan || plan.checkIn > now) continue;
      const row = existing.get(p.id);
      const checkOut = plan.checkOut <= now ? plan.checkOut : null;
      if (!row) inserts.push({ employeeId: p.id, date: today, checkIn: plan.checkIn, checkOut });
      else if (!row.checkOut && checkOut) {
         await db.update(attendance).set({ checkOut }).where(eq(attendance.id, row.id));
      }
   }
   if (inserts.length) await db.insert(attendance).values(inserts).onConflictDoNothing();
}
