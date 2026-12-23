/**
 * Demo reset: deletes the DEMO company (its people, records, payroll, … and uploaded files) and
 * the demo sign-in accounts, then reloads it from `seed.ts`. Other companies are never touched.
 * Used by the nightly Vercel Cron job (`/api/cron/reset-demo`, see vercel.json), by every deploy
 * (`vercel-build` → `db:fresh`) and by hand:
 *
 *   bun run db:reset
 */
import { and, eq, inArray, notInArray } from 'drizzle-orm';
import { closeDb, db } from './index';
import { employee, member, organization, user } from './schema';
import { seed } from './seed';
import { deletePrefix } from '../lib/storage';

export { demoEnabled as demoResetEnabled } from '../demo';

export async function resetDemoCompany() {
   const started = Date.now();
   const demos = (
      await db.select({ id: organization.id }).from(organization).where(eq(organization.isDemo, true))
   ).map((o) => o.id);

   if (demos.length) {
      // 1. Uploaded files of the demo company's employees (keys are `employees/<id>/…`).
      const people = await db
         .select({ id: employee.id })
         .from(employee)
         .where(inArray(employee.organizationId, demos));
      await Promise.all(
         people.map((p) =>
            deletePrefix(`employees/${p.id}/`).catch((err: unknown) =>
               console.warn(`[reset] file cleanup failed for employee ${p.id}:`, err),
            ),
         ),
      );

      // 2. Demo sign-in accounts: members of the demo company who belong to no other company.
      //    The platform admin is never deleted.
      const demoUsers = (
         await db.select({ id: member.userId }).from(member).where(inArray(member.organizationId, demos))
      ).map((m) => m.id);
      const alsoElsewhere = demoUsers.length
         ? (
              await db
                 .select({ id: member.userId })
                 .from(member)
                 .where(and(inArray(member.userId, demoUsers), notInArray(member.organizationId, demos)))
           ).map((m) => m.id)
         : [];
      const removable = demoUsers.filter((id) => !alsoElsewhere.includes(id));
      const superAdmin = process.env.SUPERADMIN_USERNAME ?? 'superadmin';
      if (removable.length) {
         await db
            .delete(user)
            .where(and(inArray(user.id, removable), notInArray(user.username, [superAdmin])));
      }

      // 3. The company itself: everything company-level cascades from it.
      await db.delete(organization).where(inArray(organization.id, demos));
   }

   // 4. Reload the demo company (and the platform admin if missing).
   await seed({ quiet: true });
   return { companies: demos.length, ms: Date.now() - started };
}

if (import.meta.main) {
   resetDemoCompany()
      .then((r) => console.log(`✅ Reset the demo company and reseeded it in ${r.ms} ms`))
      .finally(closeDb)
      .then(() => process.exit(0))
      .catch((err: unknown) => {
         console.error('❌ Reset failed', err);
         process.exit(1);
      });
}
