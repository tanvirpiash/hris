import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, gte, inArray, lte, ne, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { leaveDays, localDate, monthRange, rangeLabel } from '@/lib/calendar';
import { fileUrl } from '@/lib/files';
import { DEPARTMENTS, LEAVE_STATUSES, values } from '@/lib/options';
import { db } from '@/server/db';
import { employee, leaveRequest, leaveType } from '@/server/db/schema';
import { loadHolidays, loadRules } from '@/server/workforce/data';
import { approversOf, notify, usersOfEmployees } from '@/server/notify';
import { assertCanApprove, assertCanSeeWork, inOrg, nameOf, ownEmployeeId } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const isoDate = z.iso.date();
const id = z.number().int().positive();
const fullName = sql<string>`${employee.firstName} || ' ' || ${employee.lastName}`;

/** Days taken (approved) and pending per leave type in a calendar year. */
async function usage(employeeId: number, year: number) {
   const rows = await db
      .select({
         leaveTypeId: leaveRequest.leaveTypeId,
         status: leaveRequest.status,
         days: sql<number>`sum(${leaveRequest.days})::float`,
      })
      .from(leaveRequest)
      .where(
         and(
            eq(leaveRequest.employeeId, employeeId),
            inArray(leaveRequest.status, ['approved', 'pending']),
            gte(leaveRequest.startDate, `${year}-01-01`),
            lte(leaveRequest.startDate, `${year}-12-31`),
         ),
      )
      .groupBy(leaveRequest.leaveTypeId, leaveRequest.status);
   const get = (typeId: number, status: string) =>
      rows.find((r) => r.leaveTypeId === typeId && r.status === status)?.days ?? 0;
   return { used: (t: number) => get(t, 'approved'), pending: (t: number) => get(t, 'pending') };
}

/** Balances per leave type of `orgId` (the employee must already be checked to be in that company). */
async function balancesOf(orgId: number, employeeId: number, year: number) {
   const [person] = await db
      .select({ gender: employee.gender })
      .from(employee)
      .where(eq(employee.id, employeeId));
   const [types, u] = await Promise.all([
      db
         .select()
         .from(leaveType)
         .where(and(eq(leaveType.organizationId, orgId), eq(leaveType.active, true)))
         .orderBy(asc(leaveType.sortOrder)),
      usage(employeeId, year),
   ]);
   return types
      .filter((t) => !t.onlyFor || t.onlyFor === person?.gender)
      .map((t) => {
         const used = u.used(t.id);
         const pending = u.pending(t.id);
         return {
            id: t.id,
            code: t.code,
            name: t.name,
            color: t.color,
            paid: t.paid,
            allowance: t.yearlyAllowance,
            used,
            pending,
            remaining: t.yearlyAllowance === null ? null : Math.max(0, t.yearlyAllowance - used - pending),
         };
      });
}

const applyInput = z
   .object({
      leaveTypeId: id,
      startDate: isoDate,
      endDate: isoDate,
      halfDay: z.boolean().default(false),
      reason: z.string().trim().min(3, 'Tell your manager why (a few words is enough)').max(500),
   })
   .refine((v) => v.endDate >= v.startDate, {
      message: 'The end date is before the start date',
      path: ['endDate'],
   })
   .refine((v) => !v.halfDay || v.startDate === v.endDate, {
      message: 'A half day is a single date',
      path: ['halfDay'],
   });

/** Validates a leave request for `employeeId` and returns the working days it covers. */
async function check(orgId: number, employeeId: number, input: z.output<typeof applyInput>) {
   const rules = await loadRules(orgId);
   const year = Number(input.startDate.slice(0, 4));
   if (input.endDate.slice(0, 4) !== input.startDate.slice(0, 4)) {
      throw new TRPCError({
         code: 'BAD_REQUEST',
         message: 'Split leave that crosses the new year into two requests.',
      });
   }
   const today = localDate(new Date(), rules.timezone);
   const earliest = new Date(`${today}T00:00:00Z`);
   earliest.setUTCDate(earliest.getUTCDate() - 30);
   if (input.startDate < earliest.toISOString().slice(0, 10)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Leave can be backdated by 30 days at most.' });
   }
   // The leave type must be one of this company's.
   const [type] = await db
      .select()
      .from(leaveType)
      .where(and(eq(leaveType.id, input.leaveTypeId), eq(leaveType.organizationId, orgId)));
   if (!type || !type.active) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose a leave type.' });
   const [person] = await db
      .select({ gender: employee.gender })
      .from(employee)
      .where(eq(employee.id, employeeId));
   if (type.onlyFor && type.onlyFor !== person?.gender) {
      throw new TRPCError({
         code: 'BAD_REQUEST',
         message: `${type.name} isn’t available for this employee.`,
      });
   }
   const holidays = await loadHolidays(orgId, input.startDate, input.endDate);
   const days = leaveDays(input.startDate, input.endDate, input.halfDay, rules, holidays.set);
   if (days === 0) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Those dates are all weekends or holidays.' });
   }
   const [overlap] = await db
      .select({ id: leaveRequest.id, startDate: leaveRequest.startDate, endDate: leaveRequest.endDate })
      .from(leaveRequest)
      .where(
         and(
            eq(leaveRequest.employeeId, employeeId),
            inArray(leaveRequest.status, ['pending', 'approved']),
            lte(leaveRequest.startDate, input.endDate),
            gte(leaveRequest.endDate, input.startDate),
         ),
      )
      .limit(1);
   if (overlap) {
      throw new TRPCError({
         code: 'CONFLICT',
         message: `You already have leave from ${overlap.startDate} to ${overlap.endDate} in that period.`,
      });
   }
   if (type.yearlyAllowance !== null) {
      const u = await usage(employeeId, year);
      const remaining = type.yearlyAllowance - u.used(type.id) - u.pending(type.id);
      if (days > remaining) {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Only ${Math.max(0, remaining)} ${type.name.toLowerCase()} day${remaining === 1 ? '' : 's'} left this year (this request needs ${days}).`,
         });
      }
   }
   return { days, type };
}

/**
 * Someone's team inside company `orgId`: themself, their manager, colleagues with the same
 * manager, direct reports.
 */
async function teamOf(orgId: number, employeeId: number | null) {
   if (!employeeId) return [];
   const [me] = await db
      .select({ managerId: employee.managerId })
      .from(employee)
      .where(eq(employee.id, employeeId));
   const rows = await db
      .select({ id: employee.id })
      .from(employee)
      .where(
         and(
            eq(employee.organizationId, orgId),
            ne(employee.status, 'resigned'),
            or(
               eq(employee.id, employeeId),
               eq(employee.managerId, employeeId),
               me?.managerId ? eq(employee.id, me.managerId) : undefined,
               me?.managerId ? eq(employee.managerId, me.managerId) : undefined,
            ),
         ),
      );
   return rows.map((r) => r.id);
}

/** Approved and pending leave of these people that touches [from, to]. */
function leaveBetween(employeeIds: number[], from: string, to: string) {
   if (!employeeIds.length) return Promise.resolve([]);
   return db
      .select({
         id: leaveRequest.id,
         employeeId: leaveRequest.employeeId,
         startDate: leaveRequest.startDate,
         endDate: leaveRequest.endDate,
         halfDay: leaveRequest.halfDay,
         status: leaveRequest.status,
         type: { name: leaveType.name, color: leaveType.color },
      })
      .from(leaveRequest)
      .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
      .where(
         and(
            inArray(leaveRequest.employeeId, employeeIds),
            inArray(leaveRequest.status, ['approved', 'pending']),
            lte(leaveRequest.startDate, to),
            gte(leaveRequest.endDate, from),
         ),
      )
      .orderBy(asc(leaveRequest.startDate));
}

const listInput = z.object({
   /** mine: own requests; approvals: pending requests the viewer can decide; all: HR's company list. */
   scope: z.enum(['mine', 'approvals', 'all']),
   employeeId: id.optional(),
   status: z.enum(values(LEAVE_STATUSES)).optional(),
   leaveTypeId: id.optional(),
   department: z.enum(values(DEPARTMENTS)).optional(),
   from: isoDate.optional(),
   to: isoDate.optional(),
   page: z.number().int().min(1).default(1),
   pageSize: z.number().int().min(5).max(100).default(20),
});

export const leaveRouter = createTRPCRouter({
   types: viewerProcedure.query(({ ctx }) =>
      db
         .select()
         .from(leaveType)
         .where(and(eq(leaveType.organizationId, ctx.viewer.orgId), eq(leaveType.active, true)))
         .orderBy(asc(leaveType.sortOrder)),
   ),

   /** Allowance / used / pending / remaining per leave type for a year. */
   balances: viewerProcedure
      .input(z.object({ employeeId: id.optional(), year: z.number().int().min(2000).max(2100).optional() }))
      .query(async ({ ctx, input }) => {
         const employeeId = input.employeeId ?? ownEmployeeId(ctx.viewer);
         await assertCanSeeWork(ctx.viewer, employeeId);
         const rules = await loadRules(ctx.viewer.orgId);
         const year = input.year ?? Number(localDate(new Date(), rules.timezone).slice(0, 4));
         return { year, balances: await balancesOf(ctx.viewer.orgId, employeeId, year) };
      }),

   /** Working days a request would take and what's left afterwards (form preview; never throws). */
   preview: viewerProcedure
      .input(
         z.object({
            leaveTypeId: id.optional(),
            startDate: isoDate.optional(),
            endDate: isoDate.optional(),
            halfDay: z.boolean().default(false),
         }),
      )
      .query(async ({ ctx, input }) => {
         const me = ownEmployeeId(ctx.viewer);
         if (!input.startDate || !input.endDate || input.endDate < input.startDate)
            return { days: 0, remaining: null };
         const rules = await loadRules(ctx.viewer.orgId);
         const holidays = await loadHolidays(ctx.viewer.orgId, input.startDate, input.endDate);
         const days = leaveDays(input.startDate, input.endDate, input.halfDay, rules, holidays.set);
         const balance = input.leaveTypeId
            ? (await balancesOf(ctx.viewer.orgId, me, Number(input.startDate.slice(0, 4)))).find(
                 (b) => b.id === input.leaveTypeId,
              )
            : undefined;
         return {
            days,
            remaining: balance?.remaining ?? null,
            holidays: [...holidays.byDate.entries()].map(([date, name]) => ({ date, name })),
         };
      }),

   request: viewerProcedure.input(applyInput).mutation(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const { days, type } = await check(ctx.viewer.orgId, me, input);
      const [row] = await db
         .insert(leaveRequest)
         .values({ ...input, employeeId: me, days, status: 'pending' })
         .returning({ id: leaveRequest.id });
      await notify(await approversOf(me), {
         orgId: ctx.viewer.orgId,
         kind: 'leave_requested',
         title: `${await nameOf(me)} asked for ${type.name.toLowerCase()}`,
         body: `${rangeLabel(input.startDate, input.endDate)}${input.halfDay ? ' (half day)' : ''} · ${days} day${days === 1 ? '' : 's'}. “${input.reason}”`,
         href: '/leave?tab=approvals',
      });
      return { id: row!.id, days };
   }),

   cancel: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const [row] = await db
         .update(leaveRequest)
         .set({ status: 'cancelled' })
         .where(
            and(
               eq(leaveRequest.id, input.id),
               eq(leaveRequest.employeeId, me),
               eq(leaveRequest.status, 'pending'),
            ),
         )
         .returning({ id: leaveRequest.id });
      if (!row)
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Only your own pending requests can be cancelled.',
         });
      return { ok: true };
   }),

   /** Approve or reject: the requester's manager, or HR (who can also reverse a decision). */
   decide: viewerProcedure
      .input(
         z.object({
            id,
            decision: z.enum(['approved', 'rejected']),
            note: z.string().trim().max(500).optional(),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         // Only requests from people in the viewer's company exist as far as they're concerned.
         const [found] = await db
            .select({ req: leaveRequest })
            .from(leaveRequest)
            .innerJoin(employee, eq(employee.id, leaveRequest.employeeId))
            .where(and(eq(leaveRequest.id, input.id), inOrg(ctx.viewer)))
            .limit(1);
         const req = found?.req;
         if (!req) throw new TRPCError({ code: 'NOT_FOUND', message: 'Request not found' });
         await assertCanApprove(ctx.viewer, req.employeeId, 'leave');
         if (req.status === 'cancelled')
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'This request was cancelled.' });
         if (req.status !== 'pending' && !ctx.viewer.isHr) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Already decided. Ask HR to change it.' });
         }
         if (input.decision === 'approved' && req.status !== 'approved') {
            // Re-check at approval time: approved days + this request must fit the allowance.
            const [type] = await db.select().from(leaveType).where(eq(leaveType.id, req.leaveTypeId));
            if (type?.yearlyAllowance != null) {
               const u = await usage(req.employeeId, Number(req.startDate.slice(0, 4)));
               if (u.used(type.id) + req.days > type.yearlyAllowance) {
                  throw new TRPCError({
                     code: 'BAD_REQUEST',
                     message: `Not enough ${type.name.toLowerCase()} left to approve this.`,
                  });
               }
            }
         }
         await db
            .update(leaveRequest)
            .set({
               status: input.decision,
               decidedById: ctx.viewer.employeeId,
               decidedAt: new Date(),
               decisionNote: input.note || null,
            })
            .where(eq(leaveRequest.id, input.id));
         const requesterUser = (await usersOfEmployees([req.employeeId])).get(req.employeeId);
         if (requesterUser && requesterUser !== ctx.viewer.userId) {
            const [type] = await db
               .select({ name: leaveType.name })
               .from(leaveType)
               .where(eq(leaveType.id, req.leaveTypeId));
            await notify([requesterUser], {
               orgId: ctx.viewer.orgId,
               kind: 'leave_decided',
               title: `Your ${type?.name.toLowerCase() ?? 'leave'} was ${input.decision}`,
               body: `${rangeLabel(req.startDate, req.endDate)} · by ${await nameOf(ctx.viewer.employeeId)}${input.note ? `. “${input.note}”` : ''}`,
               href: '/leave',
            });
         }
         return { ok: true };
      }),

   /** Leave requests: the viewer's own, the ones waiting for them, or the whole company (HR). */
   list: viewerProcedure.input(listInput).query(async ({ ctx, input }) => {
      const requester = alias(employee, 'requester');
      const decider = alias(employee, 'decider');
      // Always inside the viewer's company, whatever the scope.
      const where: (SQL | undefined)[] = [eq(requester.organizationId, ctx.viewer.orgId)];
      if (input.scope === 'mine') {
         const employeeId = input.employeeId ?? ownEmployeeId(ctx.viewer);
         await assertCanSeeWork(ctx.viewer, employeeId);
         where.push(eq(leaveRequest.employeeId, employeeId));
      } else if (input.scope === 'approvals') {
         where.push(eq(leaveRequest.status, 'pending'));
         where.push(ne(leaveRequest.employeeId, ctx.viewer.employeeId ?? -1));
         if (!ctx.viewer.isHr) where.push(eq(requester.managerId, ctx.viewer.employeeId ?? -1));
      } else if (!ctx.viewer.isHr) {
         throw new TRPCError({ code: 'FORBIDDEN', message: 'The company leave list is for HR.' });
      }
      if (input.status && input.scope !== 'approvals') where.push(eq(leaveRequest.status, input.status));
      if (input.leaveTypeId) where.push(eq(leaveRequest.leaveTypeId, input.leaveTypeId));
      if (input.department) where.push(eq(requester.department, input.department));
      if (input.from) where.push(gte(leaveRequest.endDate, input.from));
      if (input.to) where.push(lte(leaveRequest.startDate, input.to));
      const filter = and(...where);

      const [rows, [total]] = await Promise.all([
         db
            .select({
               id: leaveRequest.id,
               employeeId: leaveRequest.employeeId,
               name: sql<string>`${requester.firstName} || ' ' || ${requester.lastName}`,
               designation: requester.designation,
               department: requester.department,
               photoKey: requester.photoKey,
               type: { id: leaveType.id, name: leaveType.name, color: leaveType.color },
               startDate: leaveRequest.startDate,
               endDate: leaveRequest.endDate,
               halfDay: leaveRequest.halfDay,
               days: leaveRequest.days,
               reason: leaveRequest.reason,
               status: leaveRequest.status,
               decidedBy: sql<string | null>`${decider.firstName} || ' ' || ${decider.lastName}`,
               decidedAt: leaveRequest.decidedAt,
               decisionNote: leaveRequest.decisionNote,
               createdAt: leaveRequest.createdAt,
            })
            .from(leaveRequest)
            .innerJoin(requester, eq(requester.id, leaveRequest.employeeId))
            .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
            .leftJoin(decider, eq(decider.id, leaveRequest.decidedById))
            .where(filter)
            .orderBy(
               input.scope === 'approvals' ? asc(leaveRequest.startDate) : desc(leaveRequest.startDate),
               desc(leaveRequest.id),
            )
            .limit(input.pageSize)
            .offset((input.page - 1) * input.pageSize),
         db
            .select({ n: count() })
            .from(leaveRequest)
            .innerJoin(requester, eq(requester.id, leaveRequest.employeeId))
            .where(filter),
      ]);
      return {
         rows: rows.map((r) => ({ ...r, photoUrl: r.photoKey ? fileUrl(r.photoKey) : null })),
         total: total?.n ?? 0,
      };
   }),

   /** How many requests are waiting for the viewer (nav badge). */
   pendingCount: viewerProcedure.query(async ({ ctx }) => {
      const requester = alias(employee, 'requester');
      const [row] = await db
         .select({ n: count() })
         .from(leaveRequest)
         .innerJoin(requester, eq(requester.id, leaveRequest.employeeId))
         .where(
            and(
               eq(requester.organizationId, ctx.viewer.orgId),
               eq(leaveRequest.status, 'pending'),
               ne(leaveRequest.employeeId, ctx.viewer.employeeId ?? -1),
               ctx.viewer.isHr ? undefined : eq(requester.managerId, ctx.viewer.employeeId ?? -1),
            ),
         );
      return row?.n ?? 0;
   }),

   /**
    * Month view of who is off: approved and pending leave for the viewer's team (themself, their
    * manager, colleagues with the same manager, their direct reports) or, for HR, the company.
    */
   calendar: viewerProcedure
      .input(
         z.object({
            month: z.string().regex(/^\d{4}-\d{2}$/),
            department: z.enum(values(DEPARTMENTS)).optional(),
         }),
      )
      .query(async ({ ctx, input }) => {
         const { start, end } = monthRange(input.month);
         const team = ctx.viewer.isHr ? null : await teamOf(ctx.viewer.orgId, ctx.viewer.employeeId);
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
                  ne(employee.status, 'resigned'),
                  team ? inArray(employee.id, team.length ? team : [-1]) : undefined,
                  input.department ? eq(employee.department, input.department) : undefined,
               ),
            )
            .orderBy(asc(fullName));
         const ids = people.map((p) => p.id);
         const [entries, holidays, rules] = await Promise.all([
            leaveBetween(ids, start, end),
            loadHolidays(ctx.viewer.orgId, start, end),
            loadRules(ctx.viewer.orgId),
         ]);
         return {
            start,
            end,
            /** Company-local today, so the browser's own time zone doesn't matter. */
            today: localDate(new Date(), rules.timezone),
            scope: team ? ('team' as const) : ('company' as const),
            workDays: rules.workDays,
            holidays: [...holidays.byDate.entries()].map(([date, name]) => ({ date, name })),
            // Only people with leave this month: a calendar of 60 empty rows helps nobody.
            people: people
               .filter((p) => entries.some((e) => e.employeeId === p.id))
               .map((p) => ({ ...p, photoUrl: p.photoKey ? fileUrl(p.photoKey) : null })),
            entries,
         };
      }),

   /**
    * Teammates of `employeeId` who are off (approved or pending) during a date range: shown while
    * applying and while approving, so clashes are visible.
    */
   overlaps: viewerProcedure
      .input(
         z.object({
            employeeId: id.optional(),
            from: isoDate,
            to: isoDate,
         }),
      )
      .query(async ({ ctx, input }) => {
         const employeeId = input.employeeId ?? ownEmployeeId(ctx.viewer);
         await assertCanSeeWork(ctx.viewer, employeeId);
         if (input.to < input.from) return [];
         const team = (await teamOf(ctx.viewer.orgId, employeeId)).filter((x) => x !== employeeId);
         if (!team.length) return [];
         const entries = await leaveBetween(team, input.from, input.to);
         const names = new Map(
            (
               await db
                  .select({ id: employee.id, name: fullName })
                  .from(employee)
                  .where(inArray(employee.id, team))
            ).map((n) => [n.id, n.name]),
         );
         return entries.map((e) => ({ ...e, name: names.get(e.employeeId) ?? 'Someone' }));
      }),
});
