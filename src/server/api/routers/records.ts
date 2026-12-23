import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { LIST_SECTION_IDS, LIST_SECTIONS, type ListSectionId, type UploadedFile } from '@/lib/sections';
import { db } from '@/server/db';
import {
   academicQualification,
   contact,
   dependent,
   document,
   emergencyContact,
   employmentHistory,
   extracurricular,
   nominee,
   reference,
   training,
} from '@/server/db/schema';
import { assertCanAccess, assertOwnFile, parseFields } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

/** Table behind each list section. */
const TABLES = {
   contacts: contact,
   emergencyContacts: emergencyContact,
   references: reference,
   academic: academicQualification,
   employment: employmentHistory,
   training,
   activities: extracurricular,
   dependents: dependent,
   nominees: nominee,
   documents: document,
} as const satisfies Record<ListSectionId, PgTable>;

type AnyTable = PgTable & { id: PgColumn; employeeId: PgColumn; createdAt: PgColumn } & Record<
      string,
      PgColumn
   >;
const tableOf = (id: ListSectionId) => TABLES[id] as unknown as AnyTable;

const sectionId = z.enum(LIST_SECTION_IDS as [ListSectionId, ...ListSectionId[]]);

/**
 * Turns validated form values into column values: an uploaded file becomes its storage key
 * (documents also keep the file's name, type and size), and every file must belong to the employee.
 */
function toColumns(id: ListSectionId, employeeId: number, data: Record<string, unknown>) {
   const out: Record<string, unknown> = {};
   for (const field of LIST_SECTIONS[id].fields) {
      const value = data[field.key];
      if (field.type !== 'file') {
         out[field.key] = value;
         continue;
      }
      const file = value as UploadedFile | null;
      assertOwnFile(employeeId, file?.key);
      if (id === 'documents') {
         if (!file) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Attach a file.' });
         Object.assign(out, {
            fileKey: file.key,
            fileName: file.name,
            mimeType: file.mimeType,
            size: file.size,
         });
      } else {
         out[field.key] = file?.key ?? null;
      }
   }
   return out;
}

/** Nominee shares may not exceed 100% in total. */
async function assertNomineeShares(employeeId: number, proportion: number, exceptId?: number) {
   const [row] = await db
      .select({ total: sql<number>`coalesce(sum(${nominee.proportion}), 0)::int` })
      .from(nominee)
      .where(and(eq(nominee.employeeId, employeeId), exceptId ? ne(nominee.id, exceptId) : undefined));
   const total = (row?.total ?? 0) + proportion;
   if (total > 100) {
      throw new TRPCError({
         code: 'BAD_REQUEST',
         message: `Nominee shares would add up to ${total}%. Keep the total at 100% or less.`,
      });
   }
}

/** Load a record and check the viewer may touch its employee. */
async function loadOwned(id: ListSectionId, recordId: number, viewer: Parameters<typeof assertCanAccess>[0]) {
   const table = tableOf(id);
   const [row] = await db.select().from(table).where(eq(table.id, recordId)).limit(1);
   if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'That record no longer exists.' });
   // Same company + self-or-HR: update/remove below then act on this verified row only.
   await assertCanAccess(viewer, row.employeeId as number);
   return row as Record<string, unknown> & { employeeId: number };
}

export const recordsRouter = createTRPCRouter({
   /** Every record of one section for one employee (a profile list is short: no paging needed). */
   list: viewerProcedure
      .input(z.object({ section: sectionId, employeeId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
         await assertCanAccess(ctx.viewer, input.employeeId);
         const table = tableOf(input.section);
         const [sortKey, dir] = LIST_SECTIONS[input.section].sort;
         const column = table[sortKey] ?? table.createdAt;
         return (await db
            .select()
            .from(table)
            .where(eq(table.employeeId, input.employeeId))
            .orderBy(
               dir === 'desc' ? sql`${column} desc nulls last` : asc(column),
               desc(table.id),
            )) as Record<string, unknown>[];
      }),

   create: viewerProcedure
      .input(
         z.object({
            section: sectionId,
            employeeId: z.number().int().positive(),
            data: z.record(z.string(), z.unknown()),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         await assertCanAccess(ctx.viewer, input.employeeId);
         const data = parseFields(LIST_SECTIONS[input.section].fields, input.data);
         if (input.section === 'nominees')
            await assertNomineeShares(input.employeeId, data.proportion as number);
         const table = tableOf(input.section);
         const [row] = await db
            .insert(table)
            .values({ ...toColumns(input.section, input.employeeId, data), employeeId: input.employeeId })
            .returning();
         return row;
      }),

   update: viewerProcedure
      .input(
         z.object({
            section: sectionId,
            id: z.number().int().positive(),
            data: z.record(z.string(), z.unknown()),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         const existing = await loadOwned(input.section, input.id, ctx.viewer);
         const data = parseFields(LIST_SECTIONS[input.section].fields, input.data);
         if (input.section === 'nominees') {
            await assertNomineeShares(existing.employeeId, data.proportion as number, input.id);
         }
         const table = tableOf(input.section);
         const [row] = await db
            .update(table)
            .set(toColumns(input.section, existing.employeeId, data))
            .where(eq(table.id, input.id))
            .returning();
         return row;
      }),

   remove: viewerProcedure
      .input(z.object({ section: sectionId, id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
         await loadOwned(input.section, input.id, ctx.viewer);
         const table = tableOf(input.section);
         await db.delete(table).where(eq(table.id, input.id));
         return { ok: true };
      }),
});
