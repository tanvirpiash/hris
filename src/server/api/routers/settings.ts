import { TRPCError } from '@trpc/server';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { z } from 'zod';
import { minutesOf } from '@/lib/calendar';
import { db } from '@/server/db';
import { holiday, leaveType, orgSetting } from '@/server/db/schema';
import { loadRules } from '@/server/workforce/data';
import { assertHr } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const id = z.number().int().positive();

const rulesInput = z
   .object({
      workDays: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one working day').max(7),
      officeStart: time,
      officeEnd: time,
      graceMinutes: z.number().int().min(0).max(240),
      fullDayHours: z.number().min(1).max(24),
      timezone: z.string().min(1).max(60),
   })
   .refine((r) => minutesOf(r.officeEnd) > minutesOf(r.officeStart), {
      message: 'Office hours must end after they start',
      path: ['officeEnd'],
   });

function isTimeZone(tz: string) {
   try {
      return Intl.DateTimeFormat('en', { timeZone: tz }).resolvedOptions().timeZone.length > 0;
   } catch {
      return false;
   }
}

const notFound = (what: string) => new TRPCError({ code: 'NOT_FOUND', message: `${what} not found.` });

/**
 * Company rules, leave types and holidays of the viewer's company: HR reads and edits; everyone
 * may read the rules. Rows from another company are "not found".
 */
export const settingsRouter = createTRPCRouter({
   rules: viewerProcedure.query(({ ctx }) => loadRules(ctx.viewer.orgId)),

   updateRules: viewerProcedure.input(rulesInput).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can change work rules.');
      if (!isTimeZone(input.timezone)) {
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown time zone' });
      }
      const values = { ...input, workDays: [...new Set(input.workDays)].toSorted((a, b) => a - b) };
      await db
         .insert(orgSetting)
         .values({ organizationId: ctx.viewer.orgId, ...values })
         .onConflictDoUpdate({ target: orgSetting.organizationId, set: values });
      return { ok: true };
   }),

   leaveTypes: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer, 'Only HR can manage leave types.');
      return db
         .select()
         .from(leaveType)
         .where(eq(leaveType.organizationId, ctx.viewer.orgId))
         .orderBy(asc(leaveType.sortOrder));
   }),

   updateLeaveType: viewerProcedure
      .input(
         z.object({
            id,
            name: z.string().trim().min(2).max(60),
            yearlyAllowance: z.number().int().min(0).max(365).nullable(),
            active: z.boolean(),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can manage leave types.');
         const { id: typeId, ...set } = input;
         const [row] = await db
            .update(leaveType)
            .set(set)
            .where(and(eq(leaveType.id, typeId), eq(leaveType.organizationId, ctx.viewer.orgId)))
            .returning({ id: leaveType.id });
         if (!row) throw notFound('Leave type');
         return { ok: true };
      }),

   holidays: viewerProcedure
      .input(z.object({ year: z.number().int().min(2000).max(2100) }))
      .query(({ ctx, input }) =>
         db
            .select()
            .from(holiday)
            .where(
               and(
                  eq(holiday.organizationId, ctx.viewer.orgId),
                  gte(holiday.date, `${input.year}-01-01`),
                  lte(holiday.date, `${input.year}-12-31`),
               ),
            )
            .orderBy(asc(holiday.date)),
      ),

   saveHoliday: viewerProcedure
      .input(
         z.object({
            id: id.optional(),
            date: z.iso.date('Pick a date'),
            name: z.string().trim().min(2, 'Name the holiday').max(80),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can manage holidays.');
         const ours = eq(holiday.organizationId, ctx.viewer.orgId);
         const [clash] = await db
            .select({ id: holiday.id })
            .from(holiday)
            .where(and(ours, eq(holiday.date, input.date)))
            .limit(1);
         if (clash && clash.id !== input.id) {
            throw new TRPCError({ code: 'CONFLICT', message: 'There is already a holiday on that date.' });
         }
         if (input.id) {
            const [row] = await db
               .update(holiday)
               .set({ date: input.date, name: input.name })
               .where(and(eq(holiday.id, input.id), ours))
               .returning({ id: holiday.id });
            if (!row) throw notFound('Holiday');
         } else {
            await db
               .insert(holiday)
               .values({ organizationId: ctx.viewer.orgId, date: input.date, name: input.name });
         }
         return { ok: true };
      }),

   removeHoliday: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can manage holidays.');
      const [row] = await db
         .delete(holiday)
         .where(and(eq(holiday.id, input.id), eq(holiday.organizationId, ctx.viewer.orgId)))
         .returning({ id: holiday.id });
      if (!row) throw notFound('Holiday');
      return { ok: true };
   }),
});
