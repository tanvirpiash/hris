import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { localDate } from '@/lib/calendar';
import { db } from '@/server/db';
import { employee, orgSetting, payrollRun, payslip, salaryStructure } from '@/server/db/schema';
import { notify, usersOfEmployees } from '@/server/notify';
import {
   ensureDemoPayroll,
   finalizeRun,
   generateRun,
   grossOf,
   loadPayrollSettings,
   monthIsOver,
   salariesOn,
   totals,
} from '@/server/payroll/engine';
import { DEFAULT_RULES, loadRules } from '@/server/workforce/data';
import { assertHr, assertSameOrg, inOrg, ownEmployeeId } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const id = z.number().int().positive();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a month');
const money = z.number().int('Whole taka only').min(0).max(100_000_000);
const fullName = sql<string>`${employee.firstName} || ' ' || ${employee.lastName}`;

const monthLabel = (m: string) =>
   new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });

/** Payroll: salaries and monthly runs for HR; their own finalized payslips for everyone. */
export const payrollRouter = createTRPCRouter({
   /* ------------------------------------------------------------------ settings (HR) */

   settings: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer, 'Payroll settings are for HR.');
      return loadPayrollSettings(ctx.viewer.orgId);
   }),

   updateSettings: viewerProcedure
      .input(
         z.object({
            latesPerDay: z.number().int().min(0).max(31),
            deductAbsence: z.boolean(),
            pfPercent: z.number().min(0).max(50),
            dayBasis: z.enum(['calendar', 'working']),
            loanMaxMultiple: z.number().min(0).max(24),
            loanMaxInstallments: z.number().int().min(1).max(60),
            advanceMaxPercent: z.number().int().min(0).max(100),
            loanInterestPercent: z.number().min(0).max(50),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can change payroll rules.');
         const set = {
            payrollLatesPerDay: input.latesPerDay,
            payrollDeductAbsence: input.deductAbsence,
            payrollPfPercent: input.pfPercent,
            payrollDayBasis: input.dayBasis,
            loanMaxMultiple: input.loanMaxMultiple,
            loanMaxInstallments: input.loanMaxInstallments,
            advanceMaxPercent: input.advanceMaxPercent,
            loanInterestPercent: input.loanInterestPercent,
         };
         await db
            .insert(orgSetting)
            .values({ organizationId: ctx.viewer.orgId, ...DEFAULT_RULES, ...set })
            .onConflictDoUpdate({ target: orgSetting.organizationId, set });
         return { ok: true };
      }),

   /* ------------------------------------------------------------------ salaries (HR) */

   /** Everyone current, with the salary in force today (null = not set up yet). */
   salaries: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer, 'Salaries are for HR.');
      const rules = await loadRules(ctx.viewer.orgId);
      const today = localDate(new Date(), rules.timezone);
      const [people, current] = await Promise.all([
         db
            .select({
               id: employee.id,
               code: employee.employeeCode,
               name: fullName,
               designation: employee.designation,
               department: employee.department,
               joiningDate: employee.joiningDate,
            })
            .from(employee)
            .where(and(inOrg(ctx.viewer), ne(employee.status, 'resigned')))
            .orderBy(asc(employee.employeeCode)),
         salariesOn(ctx.viewer.orgId, today),
      ]);
      return people.map((p) => {
         const s = current.get(p.id) ?? null;
         return { ...p, salary: s, gross: s ? grossOf(s) : null };
      });
   }),

   /** One employee's salary history, newest first (including future changes). */
   salaryHistory: viewerProcedure.input(z.object({ employeeId: id })).query(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Salaries are for HR.');
      await assertSameOrg(ctx.viewer, input.employeeId);
      return db
         .select()
         .from(salaryStructure)
         .where(eq(salaryStructure.employeeId, input.employeeId))
         .orderBy(desc(salaryStructure.effectiveFrom));
   }),

   /** Adds a salary from a date (or replaces the one starting that same date). */
   saveSalary: viewerProcedure
      .input(
         z.object({
            employeeId: id,
            effectiveFrom: z.iso.date('Pick the date it starts'),
            basic: money.min(1, 'Enter the basic salary'),
            houseRent: money,
            medical: money,
            conveyance: money,
            otherAllowance: money,
            monthlyTax: money,
            note: z.string().trim().max(200).optional(),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can change salaries.');
         await assertSameOrg(ctx.viewer, input.employeeId);
         const { employeeId, effectiveFrom, note, ...amounts } = input;
         if (amounts.monthlyTax > grossOf(amounts)) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'Monthly tax can’t be more than the gross salary.',
            });
         }
         // A finalized month already paid this salary: changes can only start after it.
         const [lastLocked] = await db
            .select({ month: payrollRun.month })
            .from(payrollRun)
            .where(and(eq(payrollRun.organizationId, ctx.viewer.orgId), eq(payrollRun.status, 'finalized')))
            .orderBy(desc(payrollRun.month))
            .limit(1);
         if (lastLocked && effectiveFrom.slice(0, 7) <= lastLocked.month) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `Payroll is finalized up to ${monthLabel(lastLocked.month)}. Start the change after that.`,
            });
         }
         await db
            .insert(salaryStructure)
            .values({ employeeId, effectiveFrom, note: note || null, ...amounts })
            .onConflictDoUpdate({
               target: [salaryStructure.employeeId, salaryStructure.effectiveFrom],
               set: { ...amounts, note: note || null },
            });
         return { ok: true };
      }),

   removeSalary: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can change salaries.');
      // Only a salary of someone in the viewer's company.
      const [found] = await db
         .select({ salary: salaryStructure })
         .from(salaryStructure)
         .innerJoin(employee, eq(employee.id, salaryStructure.employeeId))
         .where(and(eq(salaryStructure.id, input.id), inOrg(ctx.viewer)))
         .limit(1);
      if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'Salary not found' });
      const row = found.salary;
      const [used] = await db
         .select({ n: count() })
         .from(payrollRun)
         .where(
            and(
               eq(payrollRun.organizationId, ctx.viewer.orgId),
               eq(payrollRun.status, 'finalized'),
               sql`${payrollRun.month} >= ${row.effectiveFrom.slice(0, 7)}`,
            ),
         );
      if ((used?.n ?? 0) > 0) {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'A finalized payroll used this salary, so it stays in the history.',
         });
      }
      await db.delete(salaryStructure).where(eq(salaryStructure.id, row.id));
      return { ok: true };
   }),

   /* ------------------------------------------------------------------ runs (HR) */

   runs: viewerProcedure.query(async ({ ctx }) => {
      assertHr(ctx.viewer, 'Payroll is for HR.');
      await ensureDemoPayroll(ctx.viewer.orgId);
      return db
         .select({
            id: payrollRun.id,
            month: payrollRun.month,
            status: payrollRun.status,
            finalizedAt: payrollRun.finalizedAt,
            employees: count(payslip.id),
            gross: sql<number>`coalesce(sum(${payslip.gross}), 0)::int`,
            deductions: sql<number>`coalesce(sum(${payslip.totalDeductions}), 0)::int`,
            net: sql<number>`coalesce(sum(${payslip.net}), 0)::int`,
         })
         .from(payrollRun)
         .leftJoin(payslip, eq(payslip.runId, payrollRun.id))
         .where(eq(payrollRun.organizationId, ctx.viewer.orgId))
         .groupBy(payrollRun.id)
         .orderBy(desc(payrollRun.month));
   }),

   /** A month's run and payslips (null when it hasn't been generated yet). */
   run: viewerProcedure.input(z.object({ month })).query(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Payroll is for HR.');
      await ensureDemoPayroll(ctx.viewer.orgId);
      const [run] = await db
         .select()
         .from(payrollRun)
         .where(and(eq(payrollRun.organizationId, ctx.viewer.orgId), eq(payrollRun.month, input.month)))
         .limit(1);
      const canFinalize = await monthIsOver(ctx.viewer.orgId, input.month);
      if (!run) return { run: null, slips: [], canFinalize };
      const slips = await db
         .select()
         .from(payslip)
         .where(eq(payslip.runId, run.id))
         .orderBy(asc(payslip.department), asc(payslip.employeeCode));
      return { run, slips, canFinalize };
   }),

   /** Create or recalculate the month's draft. Lists people skipped for having no salary. */
   generate: viewerProcedure.input(z.object({ month })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can run payroll.');
      return generateRun(ctx.viewer.orgId, input.month);
   }),

   /** HR's per-person adjustments on a draft. */
   adjust: viewerProcedure
      .input(
         z.object({
            slipId: id,
            bonus: money,
            otherDeduction: money,
            note: z.string().trim().max(200).optional(),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can adjust payroll.');
         const [row] = await db
            .select({ slip: payslip, status: payrollRun.status })
            .from(payslip)
            .innerJoin(payrollRun, eq(payrollRun.id, payslip.runId))
            .where(and(eq(payslip.id, input.slipId), eq(payrollRun.organizationId, ctx.viewer.orgId)))
            .limit(1);
         if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Payslip not found' });
         if (row.status !== 'draft') {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'This payroll is finalized and can’t be changed.',
            });
         }
         if ((input.bonus > 0 || input.otherDeduction > 0) && !input.note) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'Add a note so the payslip explains the adjustment.',
            });
         }
         const adj = {
            bonus: input.bonus,
            otherDeduction: input.otherDeduction,
            adjustmentNote: input.note || null,
         };
         await db
            .update(payslip)
            .set({ ...adj, ...totals({ ...row.slip, ...adj }) })
            .where(eq(payslip.id, row.slip.id));
         return { ok: true };
      }),

   /** Lock the month and tell everyone on it that their payslip is ready. */
   finalize: viewerProcedure.input(z.object({ month })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can finalize payroll.');
      const { employeeIds, repaid } = await finalizeRun(ctx.viewer.orgId, input.month, ctx.viewer.employeeId);
      const users = await usersOfEmployees(employeeIds);
      await notify([...users.values()], {
         orgId: ctx.viewer.orgId,
         kind: 'payslip_ready',
         title: `Your payslip for ${monthLabel(input.month)} is ready`,
         href: '/payroll',
      });
      for (const l of repaid) {
         const u = users.get(l.employeeId);
         if (u)
            await notify([u], {
               orgId: ctx.viewer.orgId,
               kind: 'loan_repaid',
               title: `Your salary ${l.kind === 'advance' ? 'advance' : 'loan'} is fully repaid`,
               body: `BDT ${(l.amount + l.interest).toLocaleString('en-IN')}, ${l.kind === 'advance' ? 'recovered' : 'the last instalment was taken'} from your ${monthLabel(input.month)} pay.`,
               href: '/payroll?tab=loans',
            });
      }
      return { ok: true, employees: employeeIds.length };
   }),

   /** Deletes a draft (a finalized payroll is kept for the record). */
   discard: viewerProcedure.input(z.object({ month })).mutation(async ({ ctx, input }) => {
      assertHr(ctx.viewer, 'Only HR can run payroll.');
      const [gone] = await db
         .delete(payrollRun)
         .where(
            and(
               eq(payrollRun.organizationId, ctx.viewer.orgId),
               eq(payrollRun.month, input.month),
               eq(payrollRun.status, 'draft'),
            ),
         )
         .returning({ id: payrollRun.id });
      if (!gone) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only a draft can be discarded.' });
      return { ok: true };
   }),

   /* ------------------------------------------------------------------ everyone */

   /** The viewer's own payslips from finalized payrolls, newest first. */
   mine: viewerProcedure.query(async ({ ctx }) => {
      const me = ownEmployeeId(ctx.viewer);
      await ensureDemoPayroll(ctx.viewer.orgId);
      return db
         .select({
            id: payslip.id,
            month: payrollRun.month,
            gross: payslip.gross,
            totalDeductions: payslip.totalDeductions,
            net: payslip.net,
            finalizedAt: payrollRun.finalizedAt,
         })
         .from(payslip)
         .innerJoin(payrollRun, eq(payrollRun.id, payslip.runId))
         .where(
            and(
               eq(payslip.employeeId, me),
               eq(payrollRun.organizationId, ctx.viewer.orgId),
               eq(payrollRun.status, 'finalized'),
            ),
         )
         .orderBy(desc(payrollRun.month));
   }),
});
