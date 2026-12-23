import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { DEPARTMENTS, EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, values, WORK_LOCATIONS } from '@/lib/options';
import {
   ADDRESS_FIELDS,
   BIOGRAPHICAL_FIELDS,
   FAMILY_FIELDS,
   JOB_FIELDS,
   PERSONAL_FIELDS,
   REACH_FIELDS,
   uploadedFile,
} from '@/lib/sections';
import { db } from '@/server/db';
import {
   academicQualification,
   contact,
   document,
   emergencyContact,
   employee,
   employeeAddress,
   nominee,
} from '@/server/db/schema';
import { fileUrl } from '@/lib/files';
import { assertCanAccess, assertHr, assertOwnFile, assertSameOrg, inOrg, parseFields } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const id = z.number().int().positive();

/** Editable groups of employee-row columns. `job` is HR only. */
const GROUPS = {
   personal: PERSONAL_FIELDS,
   biographical: BIOGRAPHICAL_FIELDS,
   family: FAMILY_FIELDS,
   reach: REACH_FIELDS,
   job: JOB_FIELDS,
} as const;
type Group = keyof typeof GROUPS;

const fullName = sql<string>`${employee.firstName} || ' ' || ${employee.lastName}`;
const photoUrlOf = (key: string | null) => (key ? fileUrl(key) : null);
const withPhoto = <T extends { photoKey: string | null }>(p: T) => ({
   ...p,
   photoUrl: photoUrlOf(p.photoKey),
});

/** What's still missing from a profile: a friendly checklist for the overview page. */
async function completeness(e: typeof employee.$inferSelect) {
   const countOf = async (
      table: typeof contact | typeof emergencyContact | typeof academicQualification | typeof document,
   ) => (await db.select({ n: count() }).from(table).where(eq(table.employeeId, e.id)))[0]?.n ?? 0;
   const [addresses, contacts, emergency, academic, documents, [shares]] = await Promise.all([
      db
         .select({ kind: employeeAddress.kind })
         .from(employeeAddress)
         .where(eq(employeeAddress.employeeId, e.id)),
      countOf(contact),
      countOf(emergencyContact),
      countOf(academicQualification),
      countOf(document),
      db
         .select({ total: sql<number>`coalesce(sum(${nominee.proportion}), 0)::int` })
         .from(nominee)
         .where(eq(nominee.employeeId, e.id)),
   ]);
   const items = [
      { key: 'photo', label: 'Profile photo', done: !!e.photoKey, section: '' },
      {
         key: 'personal',
         label: 'Date of birth and gender',
         done: !!(e.dateOfBirth && e.gender),
         section: 'basic',
      },
      { key: 'bio', label: 'Blood group and NID', done: !!(e.bloodGroup && e.nid), section: 'basic' },
      {
         key: 'family',
         label: 'Family details',
         done: !!(e.fathersName && e.mothersName && e.maritalStatus),
         section: 'basic',
      },
      {
         key: 'address',
         label: 'Present and permanent address',
         done: addresses.length === 2,
         section: 'basic/address',
      },
      { key: 'contacts', label: 'A contact number', done: contacts > 0, section: 'basic/contact' },
      { key: 'emergency', label: 'An emergency contact', done: emergency > 0, section: 'basic/emergency' },
      { key: 'academic', label: 'Academic qualifications', done: academic > 0, section: 'academic' },
      {
         key: 'nominees',
         label: 'Nominees adding up to 100%',
         done: (shares?.total ?? 0) === 100,
         section: 'family',
      },
      { key: 'documents', label: 'At least one document', done: documents > 0, section: 'documents' },
   ];
   return { percent: Math.round((items.filter((i) => i.done).length / items.length) * 100), items };
}

const directoryInput = z.object({
   page: z.number().int().min(1).default(1),
   pageSize: z.number().int().min(6).max(96).default(24),
   search: z.string().trim().max(100).default(''),
   department: z.enum(values(DEPARTMENTS)).optional(),
   workLocation: z.enum(values(WORK_LOCATIONS)).optional(),
   employmentType: z.enum(values(EMPLOYMENT_TYPES)).optional(),
   status: z.enum(values(EMPLOYEE_STATUSES)).optional(),
   sort: z.enum(['name', 'joiningDate', 'department', 'employeeCode']).default('name'),
   sortDir: z.enum(['asc', 'desc']).default('asc'),
});
export type DirectoryInput = z.input<typeof directoryInput>;

/** Whole days from today until the next birthday (0 = today); 29 Feb counts as 28 Feb in other years. */
function daysUntilBirthday(dob: string, today = new Date()) {
   const [, m, d] = dob.split('-').map(Number) as [number, number, number];
   const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
   const on = (year: number) => {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      return Date.UTC(year, m - 1, m === 2 && d === 29 && !leap ? 28 : d);
   };
   let next = on(today.getFullYear());
   if (next < start) next = on(today.getFullYear() + 1);
   return Math.round((next - start) / 86_400_000);
}

const like = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Directory filters, always limited to one company. */
export function directoryWhere(orgId: number, f: z.output<typeof directoryInput>) {
   const where: (SQL | undefined)[] = [
      eq(employee.organizationId, orgId),
      f.department ? eq(employee.department, f.department) : undefined,
      f.workLocation ? eq(employee.workLocation, f.workLocation) : undefined,
      f.employmentType ? eq(employee.employmentType, f.employmentType) : undefined,
      f.status ? eq(employee.status, f.status) : undefined,
      f.search
         ? or(
              ilike(fullName, like(f.search)),
              ilike(employee.employeeCode, like(f.search)),
              ilike(employee.designation, like(f.search)),
              ilike(employee.officialEmail, like(f.search)),
           )
         : undefined,
   ];
   return and(...where);
}

export const employeeRouter = createTRPCRouter({
   /** The signed-in user's own employee id (null for an HR account without a profile). */
   me: viewerProcedure.query(({ ctx }) => ({ employeeId: ctx.viewer.employeeId, isHr: ctx.viewer.isHr })),

   /** Everything the profile page header and single-record sections need. */
   profile: viewerProcedure.input(z.object({ id })).query(async ({ ctx, input }) => {
      await assertCanAccess(ctx.viewer, input.id);
      const manager = alias(employee, 'manager');
      const [row] = await db
         .select({
            employee,
            manager: {
               id: manager.id,
               firstName: manager.firstName,
               lastName: manager.lastName,
               designation: manager.designation,
            },
         })
         .from(employee)
         .leftJoin(manager, eq(manager.id, employee.managerId))
         .where(and(eq(employee.id, input.id), inOrg(ctx.viewer)))
         .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Employee not found' });
      const addresses = await db
         .select()
         .from(employeeAddress)
         .where(eq(employeeAddress.employeeId, input.id));
      return {
         ...row.employee,
         photoUrl: photoUrlOf(row.employee.photoKey),
         manager: row.manager?.id
            ? { ...row.manager, name: `${row.manager.firstName} ${row.manager.lastName}` }
            : null,
         present: addresses.find((a) => a.kind === 'present') ?? null,
         permanent: addresses.find((a) => a.kind === 'permanent') ?? null,
         isSelf: ctx.viewer.employeeId === input.id,
         canEditJob: ctx.viewer.isHr,
      };
   }),

   /** Save one group of profile fields. Job details: HR only. */
   updateGroup: viewerProcedure
      .input(
         z.object({
            id,
            group: z.enum(Object.keys(GROUPS) as [Group, ...Group[]]),
            data: z.record(z.string(), z.unknown()),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         await assertCanAccess(ctx.viewer, input.id);
         if (input.group === 'job') assertHr(ctx.viewer, 'Only HR can change job details.');
         const data = parseFields(GROUPS[input.group], input.data);
         if (input.group === 'job') {
            const [clash] = await db
               .select({ id: employee.id })
               .from(employee)
               .where(
                  and(
                     inOrg(ctx.viewer),
                     eq(employee.employeeCode, data.employeeCode as string),
                     sql`${employee.id} <> ${input.id}`,
                  ),
               )
               .limit(1);
            if (clash)
               throw new TRPCError({ code: 'CONFLICT', message: 'Another employee already has that ID.' });
         }
         await db
            .update(employee)
            .set(data)
            .where(and(eq(employee.id, input.id), inOrg(ctx.viewer)));
         return { ok: true };
      }),

   /** HR: who this person reports to. */
   setManager: viewerProcedure
      .input(z.object({ id, managerId: id.nullable() }))
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer);
         if (input.managerId === input.id) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Someone can’t report to themselves.' });
         }
         await assertSameOrg(ctx.viewer, input.id);
         // The manager must work for the same company.
         if (input.managerId !== null) await assertSameOrg(ctx.viewer, input.managerId);
         await db
            .update(employee)
            .set({ managerId: input.managerId })
            .where(and(eq(employee.id, input.id), inOrg(ctx.viewer)));
         return { ok: true };
      }),

   setAddress: viewerProcedure
      .input(
         z.object({ id, kind: z.enum(['present', 'permanent']), data: z.record(z.string(), z.unknown()) }),
      )
      .mutation(async ({ ctx, input }) => {
         await assertCanAccess(ctx.viewer, input.id);
         const data = parseFields(ADDRESS_FIELDS, input.data) as typeof employeeAddress.$inferInsert;
         await db
            .insert(employeeAddress)
            .values({ ...data, employeeId: input.id, kind: input.kind })
            .onConflictDoUpdate({ target: [employeeAddress.employeeId, employeeAddress.kind], set: data });
         return { ok: true };
      }),

   setPhoto: viewerProcedure
      .input(z.object({ id, file: uploadedFile.nullable() }))
      .mutation(async ({ ctx, input }) => {
         await assertCanAccess(ctx.viewer, input.id);
         assertOwnFile(input.id, input.file?.key);
         await db
            .update(employee)
            .set({ photoKey: input.file?.key ?? null })
            .where(and(eq(employee.id, input.id), inOrg(ctx.viewer)));
         return { photoUrl: photoUrlOf(input.file?.key ?? null) };
      }),

   /** HR directory: filtered, sorted and paginated on the database. */
   directory: viewerProcedure.input(directoryInput).query(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'The directory is for HR.');
      const sortColumn = {
         name: fullName,
         joiningDate: employee.joiningDate,
         department: employee.department,
         employeeCode: employee.employeeCode,
      }[input.sort];
      const where = directoryWhere(ctx.viewer.orgId, input);
      const [rows, [total]] = await Promise.all([
         db
            .select({
               id: employee.id,
               name: fullName,
               employeeCode: employee.employeeCode,
               designation: employee.designation,
               department: employee.department,
               workLocation: employee.workLocation,
               employmentType: employee.employmentType,
               status: employee.status,
               joiningDate: employee.joiningDate,
               officialEmail: employee.officialEmail,
               phone: employee.phone,
               photoKey: employee.photoKey,
            })
            .from(employee)
            .where(where)
            .orderBy(input.sortDir === 'desc' ? desc(sortColumn) : asc(sortColumn), asc(employee.id))
            .limit(input.pageSize)
            .offset((input.page - 1) * input.pageSize),
         db.select({ n: count() }).from(employee).where(where),
      ]);
      return { rows: rows.map((r) => ({ ...r, photoUrl: photoUrlOf(r.photoKey) })), total: total?.n ?? 0 };
   }),

   /** People to pick as a manager (HR). */
   people: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer);
      return db
         .select({ id: employee.id, name: fullName, designation: employee.designation })
         .from(employee)
         .where(and(inOrg(ctx.viewer), eq(employee.status, 'active')))
         .orderBy(fullName);
   }),

   /** Everyone active, with who they report to: the client draws the organization tree. */
   orgChart: viewerProcedure.query(async ({ ctx }) => {
      const rows = await db
         .select({
            id: employee.id,
            name: fullName,
            designation: employee.designation,
            department: employee.department,
            managerId: employee.managerId,
            photoKey: employee.photoKey,
         })
         .from(employee)
         .where(and(inOrg(ctx.viewer), sql`${employee.status} <> 'resigned'`))
         .orderBy(fullName);
      return rows.map(withPhoto);
   }),

   /** HR: add an employee (job details + name); they fill in the rest of their profile. */
   create: viewerProcedure
      .input(
         z.object({
            firstName: z.string().trim().min(1).max(100),
            lastName: z.string().trim().min(1).max(100),
            job: z.record(z.string(), z.unknown()),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer);
         const job = parseFields(JOB_FIELDS, input.job) as typeof employee.$inferInsert;
         const [clash] = await db
            .select({ id: employee.id })
            .from(employee)
            .where(and(inOrg(ctx.viewer), eq(employee.employeeCode, job.employeeCode)))
            .limit(1);
         if (clash)
            throw new TRPCError({ code: 'CONFLICT', message: 'Another employee already has that ID.' });
         const [row] = await db
            .insert(employee)
            .values({
               ...job,
               organizationId: ctx.viewer.orgId,
               firstName: input.firstName,
               lastName: input.lastName,
            })
            .returning({ id: employee.id });
         return row!;
      }),

   /** Suggested next employee ID (EMP-0001 style). */
   nextCode: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer);
      const [row] = await db
         .select({ n: sql<number>`coalesce(max(substring(${employee.employeeCode} from '\\d+')::int), 0)` })
         .from(employee)
         .where(inOrg(ctx.viewer));
      return `EMP-${String((row?.n ?? 0) + 1).padStart(4, '0')}`;
   }),

   /** The signed-in employee's own overview: completeness, manager and teammates. */
   myOverview: viewerProcedure.query(async ({ ctx }) => {
      const meId = ctx.viewer.employeeId;
      if (!meId) return null;
      const [me] = await db
         .select()
         .from(employee)
         .where(and(eq(employee.id, meId), inOrg(ctx.viewer)))
         .limit(1);
      if (!me) return null;
      const [check, manager, team] = await Promise.all([
         completeness(me),
         me.managerId
            ? db
                 .select({
                    id: employee.id,
                    name: fullName,
                    designation: employee.designation,
                    department: employee.department,
                    officialEmail: employee.officialEmail,
                    photoKey: employee.photoKey,
                 })
                 .from(employee)
                 .where(and(eq(employee.id, me.managerId), inOrg(ctx.viewer)))
                 .limit(1)
            : Promise.resolve([]),
         db
            .select({
               id: employee.id,
               name: fullName,
               designation: employee.designation,
               department: employee.department,
               officialEmail: employee.officialEmail,
               photoKey: employee.photoKey,
            })
            .from(employee)
            .where(
               and(
                  inOrg(ctx.viewer),
                  me.managerId
                     ? eq(employee.managerId, me.managerId)
                     : eq(employee.department, me.department),
                  sql`${employee.id} <> ${meId}`,
                  eq(employee.status, 'active'),
               ),
            )
            .orderBy(fullName)
            .limit(8),
      ]);
      return {
         name: `${me.firstName} ${me.lastName}`,
         firstName: me.firstName,
         designation: me.designation,
         department: me.department,
         joiningDate: me.joiningDate,
         photoUrl: photoUrlOf(me.photoKey),
         completeness: check,
         manager: manager[0] ? withPhoto(manager[0]) : null,
         team: team.map(withPhoto),
      };
   }),

   /** HR overview: headcount, departments, employment types, joiners, birthdays. */
   hrOverview: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer);
      const year = new Date().getFullYear();
      const [statusRows, byDepartment, byType, recent, birthdays] = await Promise.all([
         db
            .select({ status: employee.status, n: count() })
            .from(employee)
            .where(inOrg(ctx.viewer))
            .groupBy(employee.status),
         db
            .select({ department: employee.department, n: count() })
            .from(employee)
            .where(and(inOrg(ctx.viewer), eq(employee.status, 'active')))
            .groupBy(employee.department)
            .orderBy(desc(count())),
         db
            .select({ type: employee.employmentType, n: count() })
            .from(employee)
            .where(and(inOrg(ctx.viewer), eq(employee.status, 'active')))
            .groupBy(employee.employmentType),
         db
            .select({
               id: employee.id,
               name: fullName,
               designation: employee.designation,
               department: employee.department,
               joiningDate: employee.joiningDate,
               photoKey: employee.photoKey,
            })
            .from(employee)
            .where(inOrg(ctx.viewer))
            .orderBy(desc(employee.joiningDate))
            .limit(6),
         db
            .select({
               id: employee.id,
               name: fullName,
               designation: employee.designation,
               dateOfBirth: employee.dateOfBirth,
               photoKey: employee.photoKey,
            })
            .from(employee)
            .where(
               and(
                  inOrg(ctx.viewer),
                  eq(employee.status, 'active'),
                  sql`${employee.dateOfBirth} is not null`,
               ),
            ),
      ]);
      const status = Object.fromEntries(statusRows.map((r) => [r.status, r.n]));
      const joinedThisYear = (
         await db
            .select({ n: count() })
            .from(employee)
            .where(and(inOrg(ctx.viewer), sql`extract(year from ${employee.joiningDate}) = ${year}`))
      )[0]?.n;
      return {
         year,
         active: status.active ?? 0,
         onLeave: status.on_leave ?? 0,
         resigned: status.resigned ?? 0,
         joinedThisYear: joinedThisYear ?? 0,
         byDepartment,
         byType,
         recent: recent.map(withPhoto),
         birthdays: birthdays
            .map((b) => ({ ...withPhoto(b), inDays: daysUntilBirthday(b.dateOfBirth!) }))
            .filter((b) => b.inDays <= 30)
            .toSorted((a, b) => a.inDays - b.inDays)
            .slice(0, 6),
      };
   }),
});
