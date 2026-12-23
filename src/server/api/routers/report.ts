import { z } from 'zod';
import { DEPARTMENTS, values } from '@/lib/options';
import { monthlyReport } from '@/server/workforce/report';
import { assertHr } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

export const monthInput = z.object({
   month: z.string().regex(/^\d{4}-\d{2}$/, 'Pick a month'),
   department: z.enum(values(DEPARTMENTS)).optional(),
});

/** HR: monthly attendance and leave summaries (the same numbers as the Excel export). */
export const reportRouter = createTRPCRouter({
   monthly: viewerProcedure.input(monthInput).query(({ ctx, input }) => {
      assertHr(ctx.viewer, 'Reports are for HR.');
      return monthlyReport({ ...input, orgId: ctx.viewer.orgId });
   }),
});
