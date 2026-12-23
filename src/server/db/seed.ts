/**
 * Seeds an EMPTY database with the demo company (~60 employees with filled-in profiles) and two
 * sign-in accounts linked to employees. Safe to re-run: it does nothing when users exist.
 *
 *   bun run db:seed
 */
import { hashPassword } from 'better-auth/crypto';
import { count, eq } from 'drizzle-orm';
import { seedCompany } from '../demo-data/company';
import { seedWorkforce } from '../demo-data/workforce';
import { closeDb, db } from './index';
import * as s from './schema';

const id = () => crypto.randomUUID().replaceAll('-', '');

export async function createUser(u: {
   name: string;
   username: string;
   email: string;
   password: string;
   role?: 'admin' | 'user';
}) {
   const userId = id();
   await db.insert(s.user).values({
      id: userId,
      name: u.name,
      email: u.email,
      emailVerified: true,
      username: u.username.toLowerCase(),
      displayUsername: u.username,
      role: u.role ?? 'user',
   });
   await db.insert(s.account).values({
      id: id(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: await hashPassword(u.password),
      updatedAt: new Date(),
   });
   return userId;
}

/** Gives an existing employee a sign-in account. */
async function linkAccount(employeeId: number, username: string, password: string, role: 'admin' | 'user') {
   const [e] = await db.select().from(s.employee).where(eq(s.employee.id, employeeId));
   if (!e) throw new Error(`No employee ${employeeId}`);
   const userId = await createUser({
      name: `${e.firstName} ${e.lastName}`,
      username,
      email: e.officialEmail,
      password,
      role,
   });
   await db.update(s.employee).set({ userId }).where(eq(s.employee.id, employeeId));
}

export async function seed({ quiet = false } = {}) {
   const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.user);
   if (n > 0) {
      if (!quiet) console.log('ℹ️  Database already has users — skipping seed.');
      return false;
   }
   const started = Date.now();
   const company = await seedCompany(db);
   await linkAccount(company.hrEmployeeId, 'admin', process.env.SEED_ADMIN_PASSWORD ?? 'admin12345', 'admin');
   await linkAccount(
      company.staffEmployeeId,
      'employee',
      process.env.SEED_USER_PASSWORD ?? 'password123',
      'user',
   );
   const work = await seedWorkforce(db, company);
   if (!quiet) {
      console.log(
         `✅ Seeded ${company.employees} employees, ${work.attendance} check-ins, ${work.leaveRequests} leave requests, ${work.holidays} holidays in ${Date.now() - started} ms`,
      );
      console.log('   admin / admin12345 (HR) · employee / password123');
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
