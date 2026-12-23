import 'server-only';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray, lte, notInArray } from 'drizzle-orm';
import { addDays, eachDate, isWorkDay, localDate, monthRange } from '@/lib/calendar';
import { db } from '@/server/db';
import {
   employee,
   loanRepayment,
   member,
   orgSetting,
   organization,
   type PayLine,
   payrollRun,
   payslip,
   salaryStructure,
} from '@/server/db/schema';
import { demoEnabled } from '@/server/demo';
import { loadHolidays, loadRules } from '@/server/workforce/data';
import { closeRepaidLoans, installmentsDue } from './loans';
import { monthlyReport } from '@/server/workforce/report';

export type PayrollSettings = {
   latesPerDay: number;
   deductAbsence: boolean;
   pfPercent: number;
   dayBasis: 'calendar' | 'working';
   loanMaxMultiple: number;
   loanMaxInstallments: number;
   advanceMaxPercent: number;
   loanInterestPercent: number;
};

export const DEFAULT_PAYROLL: PayrollSettings = {
   latesPerDay: 0,
   deductAbsence: true,
   pfPercent: 0,
   dayBasis: 'calendar',
   loanMaxMultiple: 3,
   loanMaxInstallments: 12,
   advanceMaxPercent: 50,
   loanInterestPercent: 0,
};

/** A company's payroll rules (defaults until HR saves its own). */
export async function loadPayrollSettings(orgId: number): Promise<PayrollSettings> {
   const [row] = await db
      .select({
         latesPerDay: orgSetting.payrollLatesPerDay,
         deductAbsence: orgSetting.payrollDeductAbsence,
         pfPercent: orgSetting.payrollPfPercent,
         dayBasis: orgSetting.payrollDayBasis,
         loanMaxMultiple: orgSetting.loanMaxMultiple,
         loanMaxInstallments: orgSetting.loanMaxInstallments,
         advanceMaxPercent: orgSetting.advanceMaxPercent,
         loanInterestPercent: orgSetting.loanInterestPercent,
      })
      .from(orgSetting)
      .where(eq(orgSetting.organizationId, orgId))
      .limit(1);
   return row ?? DEFAULT_PAYROLL;
}

/**
 * Each employee's salary in force at `date` (the latest row that started on or before it), for one
 * company's employees only.
 */
export async function salariesOn(orgId: number, date: string, employeeIds?: number[]) {
   const rows = (
      await db
         .select({ salary: salaryStructure })
         .from(salaryStructure)
         .innerJoin(employee, eq(employee.id, salaryStructure.employeeId))
         .where(
            and(
               eq(employee.organizationId, orgId),
               lte(salaryStructure.effectiveFrom, date),
               employeeIds
                  ? inArray(salaryStructure.employeeId, employeeIds.length ? employeeIds : [-1])
                  : undefined,
            ),
         )
         .orderBy(desc(salaryStructure.effectiveFrom))
   ).map((r) => r.salary);
   const current = new Map<number, (typeof rows)[number]>();
   for (const r of rows) if (!current.has(r.employeeId)) current.set(r.employeeId, r);
   return current;
}

export const grossOf = (s: {
   basic: number;
   houseRent: number;
   medical: number;
   conveyance: number;
   otherAllowance: number;
}) => s.basic + s.houseRent + s.medical + s.conveyance + s.otherAllowance;

const sum = (lines: PayLine[]) => lines.reduce((n, l) => n + l.amount, 0);
const days = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} day${n === 1 ? '' : 's'}`;

/** Months that have ended in the company's time zone can be finalized. */
export async function monthIsOver(orgId: number, month: string) {
   const rules = await loadRules(orgId);
   return monthRange(month).end < localDate(new Date(), rules.timezone);
}

/**
 * Calculates every payslip for a month from the salary in force at month end and the same
 * attendance / leave numbers as the monthly report. Pure: writes nothing.
 */
export async function calculateMonth(orgId: number, month: string) {
   const { start, end } = monthRange(month);
   const [settings, report, salaries, rules, holidays, loansDue] = await Promise.all([
      loadPayrollSettings(orgId),
      monthlyReport({ orgId, month }),
      salariesOn(orgId, end),
      loadRules(orgId),
      loadHolidays(orgId, start, end),
      installmentsDue(orgId, month),
   ]);
   const calendarDays = Number(end.slice(8));
   const monthWorkingDays = [...eachDate(start, end)].filter((d) => isWorkDay(d, rules, holidays.set)).length;
   const unpaidTypes = new Set(report.types.filter((t) => !t.paid).map((t) => t.id));

   const missing: { id: number; name: string; code: string }[] = [];
   const slips = report.employees.flatMap((e) => {
      const salary = salaries.get(e.id);
      if (!salary) {
         missing.push({ id: e.id, name: e.name, code: e.code });
         return [];
      }
      const fullGross = grossOf(salary);
      // Joined during the month: paid for the calendar days from the joining date.
      const from = e.joiningDate > start ? e.joiningDate : start;
      const employedDays = [...eachDate(from, end)].length;
      const share = employedDays / calendarDays;
      const part = (n: number) => Math.round(n * share);

      const earnings: PayLine[] = [
         { label: 'Basic', amount: part(salary.basic) },
         { label: 'House rent', amount: part(salary.houseRent) },
         { label: 'Medical', amount: part(salary.medical) },
         { label: 'Conveyance', amount: part(salary.conveyance) },
         { label: 'Other allowance', amount: part(salary.otherAllowance) },
      ].filter((l) => l.amount > 0);
      if (employedDays < calendarDays) {
         earnings[0] = {
            ...earnings[0]!,
            detail: `${employedDays} of ${calendarDays} days (joined ${e.joiningDate})`,
         };
      }

      const dayRate = Math.round(
         fullGross / (settings.dayBasis === 'working' ? Math.max(1, monthWorkingDays) : calendarDays),
      );
      const unpaidLeaveDays = Object.entries(e.leaveByType)
         .filter(([typeId]) => unpaidTypes.has(Number(typeId)))
         .reduce((n, [, d]) => n + d, 0);
      const lateDays = settings.latesPerDay > 0 ? Math.floor(e.late / settings.latesPerDay) : 0;

      const deductions: PayLine[] = [];
      if (unpaidLeaveDays > 0)
         deductions.push({
            label: 'Unpaid leave',
            amount: Math.round(unpaidLeaveDays * dayRate),
            detail: days(unpaidLeaveDays),
         });
      if (settings.deductAbsence && e.absent > 0)
         deductions.push({ label: 'Absence', amount: e.absent * dayRate, detail: days(e.absent) });
      if (lateDays > 0)
         deductions.push({
            label: 'Late arrivals',
            amount: lateDays * dayRate,
            detail: `${e.late} lates = ${days(lateDays)}`,
         });
      if (settings.pfPercent > 0)
         deductions.push({
            label: 'Provident fund',
            amount: Math.round((part(salary.basic) * settings.pfPercent) / 100),
            detail: `${settings.pfPercent}% of basic`,
         });
      if (salary.monthlyTax > 0) deductions.push({ label: 'Income tax (TDS)', amount: salary.monthlyTax });
      // Loan instalments come last and only out of what's left, so pay never goes negative.
      let room = sum(earnings) - sum(deductions);
      for (const due of loansDue.get(e.id) ?? []) {
         const amount = Math.max(0, Math.min(due.amount, room));
         if (amount === 0) continue;
         room -= amount;
         deductions.push({
            label: due.label,
            amount,
            detail: amount < due.amount ? `${due.detail} (part: pay too low)` : due.detail,
            loanId: due.loanId,
         });
      }

      return [
         {
            employeeId: e.id,
            employeeCode: e.code,
            name: e.name,
            designation: e.designation,
            department: e.department,
            calendarDays,
            employedDays,
            workingDays: e.workingDays,
            presentDays: e.present,
            unpaidLeaveDays,
            absentDays: e.absent,
            lateCount: e.late,
            dayRate,
            earnings,
            deductions,
         },
      ];
   });
   return { slips, missing };
}

/** Totals with HR's adjustments; deductions never take net pay below zero. */
export function totals(s: {
   earnings: PayLine[];
   deductions: PayLine[];
   bonus: number;
   otherDeduction: number;
}) {
   const gross = sum(s.earnings) + s.bonus;
   const totalDeductions = Math.min(gross, sum(s.deductions) + s.otherDeduction);
   return { gross, totalDeductions, net: gross - totalDeductions };
}

/**
 * Creates or recalculates the month's draft. HR's adjustments (bonus, extra deduction, note) are
 * kept; people who no longer qualify (no salary, left) are dropped. Finalized months are locked.
 */
export async function generateRun(orgId: number, month: string) {
   const rules = await loadRules(orgId);
   if (monthRange(month).start > localDate(new Date(), rules.timezone)) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'That month hasn’t started yet.' });
   }
   const { slips, missing } = await calculateMonth(orgId, month);
   return db.transaction(async (tx) => {
      const [existing] = await tx
         .select()
         .from(payrollRun)
         .where(and(eq(payrollRun.organizationId, orgId), eq(payrollRun.month, month)))
         .limit(1);
      if (existing?.status === 'finalized') {
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This payroll is finalized and can’t be changed.',
         });
      }
      const run =
         existing ?? (await tx.insert(payrollRun).values({ organizationId: orgId, month }).returning())[0]!;
      const kept = new Map(
         (
            await tx
               .select({
                  employeeId: payslip.employeeId,
                  bonus: payslip.bonus,
                  otherDeduction: payslip.otherDeduction,
                  adjustmentNote: payslip.adjustmentNote,
               })
               .from(payslip)
               .where(eq(payslip.runId, run.id))
         ).map((k) => [k.employeeId, k]),
      );
      const ids = slips.map((s) => s.employeeId);
      await tx
         .delete(payslip)
         .where(and(eq(payslip.runId, run.id), ids.length ? notInArray(payslip.employeeId, ids) : undefined));
      for (const s of slips) {
         const adj = kept.get(s.employeeId) ?? { bonus: 0, otherDeduction: 0, adjustmentNote: null };
         const row = { ...s, ...adj, ...totals({ ...s, ...adj }) };
         await tx
            .insert(payslip)
            .values({ runId: run.id, ...row })
            .onConflictDoUpdate({ target: [payslip.runId, payslip.employeeId], set: row });
      }
      await tx.update(payrollRun).set({ updatedAt: new Date() }).where(eq(payrollRun.id, run.id));
      return { runId: run.id, slips: slips.length, missing };
   });
}

/**
 * Locks a draft and records its loan instalments as repaid. Returns the employees on it and any
 * loans that are now fully repaid, so the caller can tell them.
 */
export async function finalizeRun(orgId: number, month: string, byEmployeeId: number | null) {
   if (!(await monthIsOver(orgId, month))) {
      throw new TRPCError({
         code: 'BAD_REQUEST',
         message: 'A payroll can be finalized once the month is over.',
      });
   }
   return db.transaction(async (tx) => {
      const [run] = await tx
         .update(payrollRun)
         .set({ status: 'finalized', finalizedAt: new Date(), finalizedById: byEmployeeId })
         .where(
            and(
               eq(payrollRun.organizationId, orgId),
               eq(payrollRun.month, month),
               eq(payrollRun.status, 'draft'),
            ),
         )
         .returning();
      if (!run)
         throw new TRPCError({ code: 'BAD_REQUEST', message: 'There is no draft payroll for that month.' });
      const slips = await tx.select().from(payslip).where(eq(payslip.runId, run.id));

      // Loan instalments on the slips: what was actually taken (after any cap on total deductions).
      const repayments: (typeof loanRepayment.$inferInsert)[] = [];
      for (const s of slips) {
         let overflow = sum(s.deductions) + s.otherDeduction - s.totalDeductions;
         for (const line of s.deductions.toReversed()) {
            if (!line.loanId) continue;
            const taken = Math.max(0, line.amount - overflow);
            overflow = Math.max(0, overflow - line.amount);
            if (taken > 0) {
               repayments.push({
                  loanId: line.loanId,
                  amount: taken,
                  source: 'payroll',
                  month,
                  payslipId: s.id,
                  recordedById: byEmployeeId,
               });
            }
         }
      }
      const loanIds = [...new Set(repayments.map((r) => r.loanId))];
      if (loanIds.length) {
         // The draft must match each loan's current terms: a repayment, a plan change or another
         // finalized month since it was calculated would otherwise take the wrong amount.
         const dueNow = new Map(
            [...(await installmentsDue(orgId, month, tx)).values()].flat().map((d) => [d.loanId, d.amount]),
         );
         for (const loanId of loanIds) {
            const taking = repayments.filter((r) => r.loanId === loanId).reduce((n, r) => n + r.amount, 0);
            if (taking > (dueNow.get(loanId) ?? 0)) {
               throw new TRPCError({
                  code: 'CONFLICT',
                  message:
                     'Loan terms or balances changed since this draft was calculated. Recalculate, then finalize.',
               });
            }
         }
         await tx.insert(loanRepayment).values(repayments);
      }
      const repaid = await closeRepaidLoans(loanIds, tx);
      return { run, employeeIds: slips.map((s) => s.employeeId), repaid };
   });
}

/**
 * Demo company: the first time payroll is opened, last month's payroll is generated and finalized
 * so there are payslips to look at. Only for the DEMO company (never a real one), and only while it
 * has no payroll yet.
 */
export async function ensureDemoPayroll(orgId: number) {
   if (!demoEnabled()) return;
   const [org] = await db
      .select({ isDemo: organization.isDemo })
      .from(organization)
      .where(eq(organization.id, orgId))
      .limit(1);
   if (!org?.isDemo) return;
   const [any] = await db
      .select({ id: payrollRun.id })
      .from(payrollRun)
      .where(eq(payrollRun.organizationId, orgId))
      .limit(1);
   if (any) return;
   const [hasSalaries] = await db
      .select({ id: salaryStructure.id })
      .from(salaryStructure)
      .innerJoin(employee, eq(employee.id, salaryStructure.employeeId))
      .where(eq(employee.organizationId, orgId))
      .limit(1);
   if (!hasSalaries) return;
   const rules = await loadRules(orgId);
   const lastMonth = addDays(`${localDate(new Date(), rules.timezone).slice(0, 7)}-01`, -1).slice(0, 7);
   try {
      await generateRun(orgId, lastMonth);
      // Finalized "by" the company's HR (their employee record in this company).
      const [hr] = await db
         .select({ id: employee.id })
         .from(member)
         .innerJoin(
            employee,
            and(eq(employee.userId, member.userId), eq(employee.organizationId, member.organizationId)),
         )
         .where(and(eq(member.organizationId, orgId), eq(member.role, 'hr')))
         .limit(1);
      await finalizeRun(orgId, lastMonth, hr?.id ?? null);
   } catch (err) {
      // Two first visits at once: the other one created it.
      console.warn('[payroll] demo payroll skipped:', err instanceof Error ? err.message : err);
   }
}
