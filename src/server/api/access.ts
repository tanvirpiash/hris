import 'server-only';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { db } from '@/server/db';
import { type Field, validate } from '@/lib/sections';
import { employee } from '@/server/db/schema';

export type Viewer = { userId: string; isHr: boolean; employeeId: number | null };

/** The signed-in user, whether they are HR, and their own employee record (if any). */
export async function viewerOf(user: { id: string; role?: string | null }): Promise<Viewer> {
   const [own] = await db
      .select({ id: employee.id })
      .from(employee)
      .where(eq(employee.userId, user.id))
      .limit(1);
   return { userId: user.id, isHr: user.role === 'admin', employeeId: own?.id ?? null };
}

/** Employees see and edit their own profile; HR sees and edits everyone's. */
export function assertCanAccess(viewer: Viewer, employeeId: number) {
   if (viewer.isHr || viewer.employeeId === employeeId) return;
   throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only open your own profile.' });
}

/** HR-only actions (the directory, job details, adding people, …). */
export function assertHr(viewer: Viewer, message = 'Only HR can do that.') {
   if (!viewer.isHr) throw new TRPCError({ code: 'FORBIDDEN', message });
}

/** Field validation for mutations: a readable 400 instead of a raw zod error. */
export function parseFields(fields: readonly Field[], data: unknown) {
   const result = validate(fields, data);
   if (!result.ok) throw new TRPCError({ code: 'BAD_REQUEST', message: result.message });
   return result.data;
}

/** Storage keys of an employee's files all start with this prefix. */
export const filePrefix = (employeeId: number) => `employees/${employeeId}/`;

/** Rejects a file key that doesn't belong to this employee (keys come from the browser). */
export function assertOwnFile(employeeId: number, key: string | null | undefined) {
   if (key && !key.startsWith(filePrefix(employeeId))) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'That file belongs to someone else.' });
   }
}

/** True when `employeeId` reports directly to the viewer. */
export async function isManagerOf(viewer: Viewer, employeeId: number) {
   if (!viewer.employeeId) return false;
   const [row] = await db
      .select({ managerId: employee.managerId })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .limit(1);
   return row?.managerId === viewer.employeeId;
}

/** Attendance and leave: the person themself, their manager, or HR. */
export async function assertCanSeeWork(viewer: Viewer, employeeId: number) {
   if (viewer.isHr || viewer.employeeId === employeeId || (await isManagerOf(viewer, employeeId))) return;
   throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only see your own or your team’s records.' });
}

/** The viewer's own employee id, or an error for accounts without a profile. */
export function ownEmployeeId(viewer: Viewer) {
   if (!viewer.employeeId) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'This account isn’t linked to an employee.' });
   }
   return viewer.employeeId;
}
