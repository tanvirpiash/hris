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

/** Company rules, leave types and holidays: HR reads and edits; everyone may read the rules. */
export const settingsRouter = createTRPCRouter({
   rules: viewerProcedure.query(() => loadRules()),

   updateRules: viewerProcedure.input(rulesInput).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can change work rules.');
      if (!isTimeZone(input.timezone)) {
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown time zone' });
      }
      const values = { ...input, workDays: [...new Set(input.workDays)].toSorted((a, b) => a - b) };
      await db
         .insert(orgSetting)
         .values({ id: 1, ...values })
         .onConflictDoUpdate({ target: orgSetting.id, set: values });
      return { ok: true };
   }),

   leaveTypes: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer, 'Only HR can manage leave types.');
      return db.select().from(leaveType).orderBy(asc(leaveType.sortOrder));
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
         await db.update(leaveType).set(set).where(eq(leaveType.id, typeId));
         return { ok: true };
      }),

   holidays: viewerProcedure
      .input(z.object({ year: z.number().int().min(2000).max(2100) }))
      .query(({ input }) =>
         db
            .select()
            .from(holiday)
            .where(and(gte(holiday.date, `${input.year}-01-01`), lte(holiday.date, `${input.year}-12-31`)))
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
         const [clash] = await db
            .select({ id: holiday.id })
            .from(holiday)
            .where(eq(holiday.date, input.date))
            .limit(1);
         if (clash && clash.id !== input.id) {
            throw new TRPCError({ code: 'CONFLICT', message: 'There is already a holiday on that date.' });
         }
         if (input.id)
            await db
               .update(holiday)
               .set({ date: input.date, name: input.name })
               .where(eq(holiday.id, input.id));
         else await db.insert(holiday).values({ date: input.date, name: input.name });
         return { ok: true };
      }),

   removeHoliday: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can manage holidays.');
      await db.delete(holiday).where(eq(holiday.id, input.id));
      return { ok: true };
   }),
});
