import { TRPCError } from '@trpc/server';
import { and, count, desc, eq, ne, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import {
   addDays,
   dateLabel,
   hhmm,
   isWorkDay,
   localDate,
   localMinutes,
   minutesOf,
   zonedInstant,
} from '@/lib/calendar';
import { fileUrl } from '@/lib/files';
import { LEAVE_STATUSES, values } from '@/lib/options';
import { db } from '@/server/db';
import { attendance, attendanceCorrection, employee } from '@/server/db/schema';
import { approversOf, notify, usersOfEmployees } from '@/server/notify';
import { approvedLeave, loadHolidays, loadRules } from '@/server/workforce/data';
import { assertCanApprove, assertCanSeeWork, inOrg, nameOf, ownEmployeeId } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const id = z.number().int().positive();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
/** How far back a day can be corrected. */
const MAX_DAYS_BACK = 30;

const requestInput = z
   .object({
      date: z.iso.date('Pick a date'),
      checkIn: time,
      checkOut: time,
      reason: z.string().trim().min(3, 'Say what happened (a few words is enough)').max(500),
   })
   .refine((v) => minutesOf(v.checkOut) > minutesOf(v.checkIn), {
      message: 'Check-out must be after check-in',
      path: ['checkOut'],
   });

/** Attendance corrections: ask for a fix to a day's times; the manager (or HR) approves. */
export const correctionRouter = createTRPCRouter({
   /** The viewer's recorded times for a day, to pre-fill the form (local "HH:MM"). */
   day: viewerProcedure.input(z.object({ date: z.iso.date() })).query(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const rules = await loadRules(ctx.viewer.orgId);
      const [row] = await db
         .select({ checkIn: attendance.checkIn, checkOut: attendance.checkOut })
         .from(attendance)
         .where(and(eq(attendance.employeeId, me), eq(attendance.date, input.date)))
         .limit(1);
      const local = (d: Date | null | undefined) => (d ? hhmm(localMinutes(d, rules.timezone)) : null);
      return {
         checkIn: local(row?.checkIn),
         checkOut: local(row?.checkOut),
         officeStart: rules.officeStart,
         officeEnd: rules.officeEnd,
      };
   }),

   request: viewerProcedure.input(requestInput).mutation(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const rules = await loadRules(ctx.viewer.orgId);
      const now = new Date();
      const today = localDate(now, rules.timezone);
      if (input.date > today) {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'You can’t correct a day that hasn’t happened yet.',
         });
      }
      if (input.date < addDays(today, -MAX_DAYS_BACK)) {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: `Corrections are possible for the last ${MAX_DAYS_BACK} days.`,
         });
      }
      const holidays = await loadHolidays(ctx.viewer.orgId, input.date, input.date);
      if (!isWorkDay(input.date, rules, holidays.set)) {
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'That day is a weekend or holiday.' });
      }
      const leave = (await approvedLeave([me], input.date, input.date)).get(me)?.get(input.date);
      if (leave && !leave.halfDay) {
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'You were on approved leave that day.' });
      }
      const checkIn = zonedInstant(input.date, minutesOf(input.checkIn), rules.timezone);
      const checkOut = zonedInstant(input.date, minutesOf(input.checkOut), rules.timezone);
      if (checkOut > now) {
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'The check-out time is still in the future.' });
      }
      const [pending] = await db
         .select({ id: attendanceCorrection.id })
         .from(attendanceCorrection)
         .where(
            and(
               eq(attendanceCorrection.employeeId, me),
               eq(attendanceCorrection.date, input.date),
               eq(attendanceCorrection.status, 'pending'),
            ),
         )
         .limit(1);
      if (pending) {
         throw new TRPCError({
            code: 'CONFLICT',
            message: 'You already asked to fix that day. Cancel that request to send a new one.',
         });
      }
      const [row] = await db
         .insert(attendanceCorrection)
         .values({ employeeId: me, date: input.date, checkIn, checkOut, reason: input.reason })
         .returning({ id: attendanceCorrection.id });
      await notify(await approversOf(me), {
         orgId: ctx.viewer.orgId,
         kind: 'correction_requested',
         title: `${await nameOf(me)} asked to fix their attendance`,
         body: `${dateLabel(input.date)}: ${input.checkIn} – ${input.checkOut}. “${input.reason}”`,
         href: '/attendance?tab=corrections&view=approvals',
      });
      return { id: row!.id };
   }),

   cancel: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const [row] = await db
         .update(attendanceCorrection)
         .set({ status: 'cancelled' })
         .where(
            and(
               eq(attendanceCorrection.id, input.id),
               eq(attendanceCorrection.employeeId, me),
               eq(attendanceCorrection.status, 'pending'),
            ),
         )
         .returning({ id: attendanceCorrection.id });
      if (!row) {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Only your own pending requests can be cancelled.',
         });
      }
      return { ok: true };
   }),

   /** Approve (writes the times into attendance) or reject. */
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
            .select({ req: attendanceCorrection })
            .from(attendanceCorrection)
            .innerJoin(employee, eq(employee.id, attendanceCorrection.employeeId))
            .where(and(eq(attendanceCorrection.id, input.id), inOrg(ctx.viewer)))
            .limit(1);
         const req = found?.req;
         if (!req) throw new TRPCError({ code: 'NOT_FOUND', message: 'Request not found' });
         await assertCanApprove(ctx.viewer, req.employeeId, 'attendance fix');
         if (req.status !== 'pending') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: `This request is already ${req.status}.` });
         }
         await db.transaction(async (tx) => {
            // Claim it: only one decision wins if two approvers click at once.
            const [claimed] = await tx
               .update(attendanceCorrection)
               .set({
                  status: input.decision,
                  decidedById: ctx.viewer.employeeId,
                  decidedAt: new Date(),
                  decisionNote: input.note || null,
               })
               .where(and(eq(attendanceCorrection.id, req.id), eq(attendanceCorrection.status, 'pending')))
               .returning({ id: attendanceCorrection.id });
            if (!claimed) {
               throw new TRPCError({ code: 'CONFLICT', message: 'Someone else just decided this request.' });
            }
            if (input.decision === 'approved') {
               await tx
                  .insert(attendance)
                  .values({
                     employeeId: req.employeeId,
                     date: req.date,
                     checkIn: req.checkIn,
                     checkOut: req.checkOut,
                  })
                  .onConflictDoUpdate({
                     target: [attendance.employeeId, attendance.date],
                     set: { checkIn: req.checkIn, checkOut: req.checkOut },
                  });
            }
         });
         const requesterUser = (await usersOfEmployees([req.employeeId])).get(req.employeeId);
         if (requesterUser && requesterUser !== ctx.viewer.userId) {
            await notify([requesterUser], {
               orgId: ctx.viewer.orgId,
               kind: 'correction_decided',
               title: `Your attendance fix for ${dateLabel(req.date)} was ${input.decision}`,
               body: `By ${await nameOf(ctx.viewer.employeeId)}${input.note ? `. “${input.note}”` : ''}`,
               href: `/attendance?month=${req.date.slice(0, 7)}`,
            });
         }
         return { ok: true };
      }),

   /** The viewer's own requests, the ones waiting for them, or everyone's (HR). */
   list: viewerProcedure
      .input(
         z.object({
            scope: z.enum(['mine', 'approvals', 'all']),
            status: z.enum(values(LEAVE_STATUSES)).optional(),
            page: z.number().int().min(1).default(1),
            pageSize: z.number().int().min(5).max(100).default(15),
         }),
      )
      .query(async ({ ctx, input }) => {
         const requester = alias(employee, 'requester');
         const decider = alias(employee, 'decider');
         // Always inside the viewer's company, whatever the scope.
         const where: (SQL | undefined)[] = [eq(requester.organizationId, ctx.viewer.orgId)];
         if (input.scope === 'mine') {
            const me = ownEmployeeId(ctx.viewer);
            await assertCanSeeWork(ctx.viewer, me);
            where.push(eq(attendanceCorrection.employeeId, me));
         } else if (input.scope === 'approvals') {
            where.push(eq(attendanceCorrection.status, 'pending'));
            where.push(ne(attendanceCorrection.employeeId, ctx.viewer.employeeId ?? -1));
            if (!ctx.viewer.isHr) where.push(eq(requester.managerId, ctx.viewer.employeeId ?? -1));
         } else if (!ctx.viewer.isHr) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'The company list is for HR.' });
         }
         if (input.status && input.scope !== 'approvals')
            where.push(eq(attendanceCorrection.status, input.status));
         const filter = and(...where);
         const [rows, [total], rules] = await Promise.all([
            db
               .select({
                  id: attendanceCorrection.id,
                  employeeId: attendanceCorrection.employeeId,
                  name: sql<string>`${requester.firstName} || ' ' || ${requester.lastName}`,
                  designation: requester.designation,
                  photoKey: requester.photoKey,
                  date: attendanceCorrection.date,
                  checkIn: attendanceCorrection.checkIn,
                  checkOut: attendanceCorrection.checkOut,
                  recordedIn: attendance.checkIn,
                  recordedOut: attendance.checkOut,
                  reason: attendanceCorrection.reason,
                  status: attendanceCorrection.status,
                  decidedBy: sql<string | null>`${decider.firstName} || ' ' || ${decider.lastName}`,
                  decisionNote: attendanceCorrection.decisionNote,
                  createdAt: attendanceCorrection.createdAt,
               })
               .from(attendanceCorrection)
               .innerJoin(requester, eq(requester.id, attendanceCorrection.employeeId))
               .leftJoin(decider, eq(decider.id, attendanceCorrection.decidedById))
               .leftJoin(
                  attendance,
                  and(
                     eq(attendance.employeeId, attendanceCorrection.employeeId),
                     eq(attendance.date, attendanceCorrection.date),
                  ),
               )
               .where(filter)
               .orderBy(desc(attendanceCorrection.date), desc(attendanceCorrection.id))
               .limit(input.pageSize)
               .offset((input.page - 1) * input.pageSize),
            db
               .select({ n: count() })
               .from(attendanceCorrection)
               .innerJoin(requester, eq(requester.id, attendanceCorrection.employeeId))
               .where(filter),
            loadRules(ctx.viewer.orgId),
         ]);
         return {
            rows: rows.map((r) => ({
               ...r,
               // Once approved, the recorded times *are* the requested ones: don't show them as "before".
               recordedIn: r.status === 'approved' ? null : r.recordedIn,
               recordedOut: r.status === 'approved' ? null : r.recordedOut,
               photoUrl: r.photoKey ? fileUrl(r.photoKey) : null,
            })),
            total: total?.n ?? 0,
            timezone: rules.timezone,
         };
      }),

   /** Requests waiting for the viewer (tab badge). */
   pendingCount: viewerProcedure.query(async ({ ctx }) => {
      const requester = alias(employee, 'requester');
      const [row] = await db
         .select({ n: count() })
         .from(attendanceCorrection)
         .innerJoin(requester, eq(requester.id, attendanceCorrection.employeeId))
         .where(
            and(
               eq(requester.organizationId, ctx.viewer.orgId),
               eq(attendanceCorrection.status, 'pending'),
               ne(attendanceCorrection.employeeId, ctx.viewer.employeeId ?? -1),
               ctx.viewer.isHr ? undefined : eq(requester.managerId, ctx.viewer.employeeId ?? -1),
            ),
         );
      return row?.n ?? 0;
   }),
});
