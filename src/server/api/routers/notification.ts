import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/server/db';
import { notification, userPreference } from '@/server/db/schema';
import { emailConfigured, remindMissedCheckouts } from '@/server/notify';
import { createTRPCRouter, viewerProcedure } from '../trpc';

/** The bell: the viewer's latest notices IN THE ACTIVE COMPANY, read state and email preference. */
export const notificationRouter = createTRPCRouter({
   /** Latest notices plus the unread count. Also creates any due missed-check-out reminders. */
   list: viewerProcedure.query(async ({ ctx }) => {
      const { userId, employeeId, orgId } = ctx.viewer;
      if (employeeId) await remindMissedCheckouts(orgId, employeeId, userId);
      const mine = and(eq(notification.userId, userId), eq(notification.organizationId, orgId));
      const [items, [unread]] = await Promise.all([
         db
            .select()
            .from(notification)
            .where(mine)
            .orderBy(desc(notification.createdAt), desc(notification.id))
            .limit(30),
         db
            .select({ n: count() })
            .from(notification)
            .where(and(mine, isNull(notification.readAt))),
      ]);
      return { items, unread: unread?.n ?? 0 };
   }),

   markRead: viewerProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
         await db
            .update(notification)
            .set({ readAt: new Date() })
            .where(
               and(
                  eq(notification.id, input.id),
                  eq(notification.userId, ctx.viewer.userId),
                  isNull(notification.readAt),
               ),
            );
         return { ok: true };
      }),

   markAllRead: viewerProcedure.mutation(async ({ ctx }) => {
      await db
         .update(notification)
         .set({ readAt: new Date() })
         .where(
            and(
               eq(notification.userId, ctx.viewer.userId),
               eq(notification.organizationId, ctx.viewer.orgId),
               isNull(notification.readAt),
            ),
         );
      return { ok: true };
   }),

   preferences: viewerProcedure.query(async ({ ctx }) => {
      const [row] = await db
         .select({ emailNotifications: userPreference.emailNotifications })
         .from(userPreference)
         .where(eq(userPreference.userId, ctx.viewer.userId))
         .limit(1);
      return { emailNotifications: row?.emailNotifications ?? false, emailAvailable: emailConfigured() };
   }),

   setEmail: viewerProcedure.input(z.object({ enabled: z.boolean() })).mutation(async ({ ctx, input }) => {
      await db
         .insert(userPreference)
         .values({ userId: ctx.viewer.userId, emailNotifications: input.enabled })
         .onConflictDoUpdate({
            target: userPreference.userId,
            set: { emailNotifications: input.enabled },
         });
      return { ok: true };
   }),
});
