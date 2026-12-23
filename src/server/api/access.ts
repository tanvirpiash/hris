import 'server-only';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/server/db';
import { type Field, validate } from '@/lib/sections';
import { employee, member, organization } from '@/server/db/schema';

/*
 * Tenancy rule: everything a viewer touches must belong to their ACTIVE company (`viewer.orgId`).
 * Rows that hang off an employee (profile records, attendance, leave, payslips, loans, …) are
 * scoped through that employee, so every check below that takes an employee id also verifies the
 * employee is in the viewer's company. Queries that list company-wide data filter with `inOrg`.
 */

/** Cookie holding the company the user last switched to (always re-checked against membership). */
export const ORG_COOKIE = 'hris_org';

export type Membership = { orgId: number; name: string; role: 'hr' | 'employee' };

/** A signed-in user inside one company. */
export type Viewer = {
   userId: string;
   orgId: number;
   orgName: string;
   /** HR in the active company. */
   isHr: boolean;
   /** Platform owner (creates companies); not HR anywhere unless also a member. */
   isSuperAdmin: boolean;
   /** Their employee record in the active company, if any. */
   employeeId: number | null;
   memberships: Membership[];
};

/** Before a company is resolved (e.g. a super-admin with no company of their own). */
export type MaybeViewer = Omit<Viewer, 'orgId' | 'orgName' | 'isHr' | 'employeeId'> & {
   orgId: number | null;
   orgName: string | null;
   isHr: boolean;
   employeeId: number | null;
};

/** The company id from the `hris_org` cookie in a Cookie header, if any. */
export function orgFromCookieHeader(cookieHeader: string | null | undefined) {
   const raw = cookieHeader
      ?.split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${ORG_COOKIE}=`))
      ?.slice(ORG_COOKIE.length + 1);
   const id = Number(raw);
   return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Who is asking, and in which company: the preferred one (cookie) if they belong to it, else the
 * first company they belong to. The cookie alone never grants access.
 */
export async function viewerOf(
   user: { id: string; role?: string | null },
   preferredOrgId?: number | null,
): Promise<MaybeViewer> {
   const memberships = (
      await db
         .select({ orgId: member.organizationId, name: organization.name, role: member.role })
         .from(member)
         .innerJoin(organization, eq(organization.id, member.organizationId))
         .where(eq(member.userId, user.id))
         .orderBy(asc(organization.name))
   ).map((m) => ({ ...m, role: m.role as Membership['role'] }));
   const active = memberships.find((m) => m.orgId === preferredOrgId) ?? memberships[0] ?? null;
   const base = { userId: user.id, isSuperAdmin: user.role === 'admin', memberships };
   if (!active) return { ...base, orgId: null, orgName: null, isHr: false, employeeId: null };
   const [own] = await db
      .select({ id: employee.id })
      .from(employee)
      .where(and(eq(employee.userId, user.id), eq(employee.organizationId, active.orgId)))
      .limit(1);
   return {
      ...base,
      orgId: active.orgId,
      orgName: active.name,
      isHr: active.role === 'hr',
      employeeId: own?.id ?? null,
   };
}

/** Narrows to a viewer inside a company, or refuses (accounts that belong to no company). */
export function requireOrg(viewer: MaybeViewer): Viewer {
   if (viewer.orgId === null || viewer.orgName === null) {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Your account isn’t part of any company.' });
   }
   return viewer as Viewer;
}

/** `where` condition: employee rows of the viewer's company. */
export const inOrg = (viewer: Pick<Viewer, 'orgId'>) => eq(employee.organizationId, viewer.orgId);

/**
 * The employee exists AND is in the viewer's company. Anything else is "not found" (we don't
 * reveal that an id belongs to another company).
 */
export async function assertSameOrg(viewer: Pick<Viewer, 'orgId'>, employeeId: number) {
   const [row] = await db
      .select({ orgId: employee.organizationId })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .limit(1);
   if (!row || row.orgId !== viewer.orgId) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Employee not found.' });
   }
}

/** Employees see and edit their own profile; HR sees and edits everyone's in their company. */
export async function assertCanAccess(viewer: Viewer, employeeId: number) {
   if (viewer.employeeId === employeeId) return;
   if (viewer.isHr) return assertSameOrg(viewer, employeeId);
   throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only open your own profile.' });
}

/** HR-only actions (the directory, job details, adding people, …) in the active company. */
export function assertHr(viewer: Viewer, message = 'Only HR can do that.') {
   if (!viewer.isHr) throw new TRPCError({ code: 'FORBIDDEN', message });
}

/** Field validation for mutations: a readable 400 instead of a raw zod error. */
export function parseFields(fields: readonly Field[], data: unknown) {
   const result = validate(fields, data);
   if (!result.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: result.message });
   return result.data;
}

/** Storage keys of an employee's files all start with this prefix (employee ids are global). */
export const filePrefix = (employeeId: number) => `employees/${employeeId}/`;

/** Rejects a file key that doesn't belong to this employee (keys come from the browser). */
export function assertOwnFile(employeeId: number, key: string | null | undefined) {
   if (key && !key.startsWith(filePrefix(employeeId))) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'That file belongs to someone else.' });
   }
}

/** True when `employeeId` reports directly to the viewer (which implies the same company). */
export async function isManagerOf(viewer: Viewer, employeeId: number) {
   if (!viewer.employeeId) return false;
   const [row] = await db
      .select({ managerId: employee.managerId, orgId: employee.organizationId })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .limit(1);
   return row?.orgId === viewer.orgId && row.managerId === viewer.employeeId;
}

/** Attendance and leave: the person themself, their manager, or HR (same company). */
export async function assertCanSeeWork(viewer: Viewer, employeeId: number) {
   if (viewer.employeeId === employeeId || (await isManagerOf(viewer, employeeId))) return;
   if (viewer.isHr) return assertSameOrg(viewer, employeeId);
   throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only see your own or your team’s records.' });
}

/** The viewer's own employee id, or an error for accounts without a profile. */
export function ownEmployeeId(viewer: Viewer) {
   if (!viewer.employeeId) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'This account isn’t linked to an employee.' });
   }
   return viewer.employeeId;
}

/** Approving a request (leave, attendance fix): the requester's manager or HR, never the requester. */
export async function assertCanApprove(viewer: Viewer, requesterId: number, noun = 'request') {
   if (viewer.employeeId === requesterId) {
      throw new TRPCError({ code: 'FORBIDDEN', message: `You can’t approve your own ${noun}.` });
   }
   if (await isManagerOf(viewer, requesterId)) return;
   if (viewer.isHr) return assertSameOrg(viewer, requesterId);
   throw new TRPCError({ code: 'FORBIDDEN', message: `Only their manager or HR can decide this ${noun}.` });
}

/** "First Last" for an employee id (notification text). */
export async function nameOf(employeeId: number | null) {
   if (!employeeId) return 'HR';
   const [row] = await db
      .select({ first: employee.firstName, last: employee.lastName })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .limit(1);
   return row ? `${row.first} ${row.last}` : 'Someone';
}
