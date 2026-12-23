import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { localDate } from '@/lib/calendar';
import { createUser, temporaryPassword } from '@/server/accounts';
import { db } from '@/server/db';
import { employee, member, organization, user } from '@/server/db/schema';
import { setupCompanyDefaults } from '@/server/demo-data/workforce';
import { DEFAULT_RULES } from '@/server/workforce/plan';
import { createTRPCRouter, superAdminProcedure } from '../trpc';

const slugify = (name: string) =>
   name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'company';

const hrInput = z.object({
   firstName: z.string().trim().min(1, 'First name').max(60),
   lastName: z.string().trim().min(1, 'Last name').max(60),
   email: z.email('A work email'),
   username: z
      .string()
      .trim()
      .min(3, 'At least 3 characters')
      .max(32)
      .regex(/^[a-zA-Z0-9._-]+$/, 'Letters, numbers, dots, dashes and underscores only'),
   designation: z.string().trim().min(2).max(80).default('HR Manager'),
});

/** Fails early (and readably) when a username or email is already taken by any account. */
async function assertAccountFree(username: string, email: string) {
   const [taken] = await db
      .select({ username: user.username, email: user.email })
      .from(user)
      .where(
         sql`lower(${user.username}) = ${username.toLowerCase()} or lower(${user.email}) = ${email.toLowerCase()}`,
      )
      .limit(1);
   if (taken) {
      throw new TRPCError({
         code: 'CONFLICT',
         message:
            taken.username?.toLowerCase() === username.toLowerCase()
               ? `The username “${username}” is taken.`
               : `An account already uses ${email}.`,
      });
   }
}

/**
 * Adds an HR admin to a company: their employee record, a sign-in account with a one-time
 * password (returned once, to hand over) and an HR membership.
 */
async function addHrAdmin(orgId: number, hr: z.output<typeof hrInput>) {
   await assertAccountFree(hr.username, hr.email);
   const [{ n } = { n: 0 }] = await db
      .select({ n: count() })
      .from(employee)
      .where(eq(employee.organizationId, orgId));
   const password = temporaryPassword();
   const userId = await createUser({
      name: `${hr.firstName} ${hr.lastName}`,
      username: hr.username,
      email: hr.email,
      password,
   });
   // Next free code in this company ("EMP-0001" for the very first person).
   let seq = n + 1;
   for (;;) {
      const code = `EMP-${String(seq).padStart(4, '0')}`;
      const [clash] = await db
         .select({ id: employee.id })
         .from(employee)
         .where(and(eq(employee.organizationId, orgId), eq(employee.employeeCode, code)))
         .limit(1);
      if (!clash) {
         await db.insert(employee).values({
            organizationId: orgId,
            userId,
            employeeCode: code,
            firstName: hr.firstName,
            lastName: hr.lastName,
            designation: hr.designation,
            department: 'human_resources',
            workLocation: 'dhaka',
            joiningDate: localDate(new Date(), DEFAULT_RULES.timezone),
            officialEmail: hr.email,
         });
         break;
      }
      seq++;
   }
   await db.insert(member).values({ organizationId: orgId, userId, role: 'hr' });
   return { username: hr.username.toLowerCase(), temporaryPassword: password };
}

/** The platform admin's tools: companies and their HR admins. Nobody else can call these. */
export const platformRouter = createTRPCRouter({
   companies: superAdminProcedure.query(async () => {
      const orgs = await db
         .select({
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            isDemo: organization.isDemo,
            createdAt: organization.createdAt,
         })
         .from(organization)
         .orderBy(asc(organization.name));
      const [people, members] = await Promise.all([
         db
            .select({ orgId: employee.organizationId, n: count() })
            .from(employee)
            .where(sql`${employee.status} <> 'resigned'`)
            .groupBy(employee.organizationId),
         db
            .select({
               orgId: member.organizationId,
               name: user.name,
               username: user.username,
               role: member.role,
            })
            .from(member)
            .innerJoin(user, eq(user.id, member.userId))
            .where(eq(member.role, 'hr')),
      ]);
      return orgs.map((o) => ({
         ...o,
         employees: people.find((p) => p.orgId === o.id)?.n ?? 0,
         hr: members.filter((m) => m.orgId === o.id).map((m) => ({ name: m.name, username: m.username })),
      }));
   }),

   /** A new company with default rules, leave types and holidays, and its first HR admin. */
   createCompany: superAdminProcedure
      .input(z.object({ name: z.string().trim().min(2, 'Name the company').max(80), hr: hrInput }))
      .mutation(async ({ input }) => {
         await assertAccountFree(input.hr.username, input.hr.email);
         let slug = slugify(input.name);
         for (let i = 2; ; i++) {
            const [clash] = await db
               .select({ id: organization.id })
               .from(organization)
               .where(eq(organization.slug, slug))
               .limit(1);
            if (!clash) break;
            slug = `${slugify(input.name)}-${i}`;
         }
         const [org] = await db
            .insert(organization)
            .values({ name: input.name, slug })
            .returning({ id: organization.id });
         try {
            await setupCompanyDefaults(db, org!.id);
            const hr = await addHrAdmin(org!.id, input.hr);
            return { orgId: org!.id, name: input.name, ...hr };
         } catch (err) {
            // Don't leave a half-made company behind: deleting it removes its employees and
            // memberships; the sign-in account (if it was created) is removed explicitly. The
            // username was free before this call, so an account with it is the one we made.
            await db.delete(organization).where(eq(organization.id, org!.id));
            await db.delete(user).where(eq(user.username, input.hr.username.toLowerCase()));
            throw err;
         }
      }),

   /** Another HR admin for an existing company (e.g. the first one left). */
   addHrAdmin: superAdminProcedure
      .input(z.object({ orgId: z.number().int().positive(), hr: hrInput }))
      .mutation(async ({ input }) => {
         const [org] = await db
            .select({ id: organization.id, name: organization.name })
            .from(organization)
            .where(eq(organization.id, input.orgId))
            .limit(1);
         if (!org) throw new TRPCError({ code: 'NOT_FOUND', message: 'Company not found' });
         return { ...(await addHrAdmin(org.id, input.hr)), name: org.name };
      }),
});
