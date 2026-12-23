/**
 * Seeds an EMPTY database with the demo company (~60 employees with filled-in profiles) and two
 * sign-in accounts linked to employees. Safe to re-run: it does nothing when users exist.
 *
 *   bun run db:seed
 */
import { eq } from 'drizzle-orm';
import { seedCompany } from '../demo-data/company';
import { seedWorkforce } from '../demo-data/workforce';
import { createUser } from '../accounts';
import { closeDb, db } from './index';
import * as s from './schema';

/**
 * Gives an existing employee a sign-in account and makes it a member of their company. If the
 * username already exists (a demo account that also belongs to another company survives the demo
 * reset), that account is reused.
 */
async function linkAccount(employeeId: number, username: string, password: string, role: 'hr' | 'employee') {
   const [e] = await db.select().from(s.employee).where(eq(s.employee.id, employeeId));
   if (!e) throw new Error(`No employee ${employeeId}`);
   const [existing] = await db
      .select({ id: s.user.id })
      .from(s.user)
      .where(eq(s.user.username, username.toLowerCase()))
      .limit(1);
   const userId =
      existing?.id ??
      (await createUser({
         name: `${e.firstName} ${e.lastName}`,
         username,
         email: e.officialEmail,
         password,
      }));
   await db.update(s.employee).set({ userId }).where(eq(s.employee.id, employeeId));
   await db.insert(s.member).values({ organizationId: e.organizationId, userId, role }).onConflictDoNothing();
}

/** The platform owner: creates companies and their first HR admin (global `admin` role). */
export async function ensureSuperAdmin() {
   const username = process.env.SUPERADMIN_USERNAME ?? 'superadmin';
   const [found] = await db
      .select({ id: s.user.id })
      .from(s.user)
      .where(eq(s.user.username, username))
      .limit(1);
   if (found) return false;
   const password = process.env.SEED_SUPERADMIN_PASSWORD;
   // A deployed app must never get the well-known default password: the platform admin can create
   // companies and HR admins. Locally the default is fine.
   const deployed = Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production';
   if (deployed && (!password || password.length < 12)) {
      console.warn('[seed] Platform admin NOT created: set SEED_SUPERADMIN_PASSWORD (12+ characters).');
      return false;
   }
   await createUser({
      name: 'Platform admin',
      username,
      email: process.env.SUPERADMIN_EMAIL ?? 'platform@example.com',
      password: password ?? 'superadmin123',
      role: 'admin',
   });
   return true;
}

/** The public demo company (~60 employees, attendance, leave, payroll…) and its two accounts. */
async function seedDemoCompany() {
   const [org] = await db
      .insert(s.organization)
      .values({ name: 'Demo company', slug: 'demo', isDemo: true })
      .returning({ id: s.organization.id });
   const company = await seedCompany(db, org!.id);
   await linkAccount(company.hrEmployeeId, 'admin', process.env.SEED_ADMIN_PASSWORD ?? 'admin12345', 'hr');
   await linkAccount(
      company.staffEmployeeId,
      'employee',
      process.env.SEED_USER_PASSWORD ?? 'password123',
      'employee',
   );
   const work = await seedWorkforce(db, org!.id, company);
   return { orgId: org!.id, employees: company.employees, ...work };
}

/**
 * Makes sure the platform admin and the demo company exist. Idempotent: does nothing for what's
 * already there, and never touches other companies.
 */
export async function seed({ quiet = false } = {}) {
   const started = Date.now();
   const createdAdmin = await ensureSuperAdmin();
   const [demo] = await db
      .select({ id: s.organization.id })
      .from(s.organization)
      .where(eq(s.organization.isDemo, true))
      .limit(1);
   if (demo) {
      if (!quiet && !createdAdmin) console.log('ℹ️  Demo company already exists — nothing to seed.');
      return false;
   }
   const work = await seedDemoCompany();
   if (!quiet) {
      console.log(
         `✅ Seeded the demo company: ${work.employees} employees, ${work.attendance} check-ins, ${work.leaveRequests} leave requests, ${work.holidays} holidays in ${Date.now() - started} ms`,
      );
      console.log(
         '   Demo: admin / admin12345 (HR) · employee / password123 · Platform: superadmin / superadmin123',
      );
   }
   return true;
}

if (import.meta.main) {
   seed()
      .finally(closeDb)
      .then(() => process.exit(0))
      .catch((err: unknown) => {
         console.error('❌ Seed failed', err);
         process.exit(1);
      });
}
