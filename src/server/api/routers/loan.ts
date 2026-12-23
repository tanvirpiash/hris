import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, inArray, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { localDate } from '@/lib/calendar';
import { db } from '@/server/db';
import { employee, loan, loanRepayment } from '@/server/db/schema';
import { hrOf, notify, usersOfEmployees } from '@/server/notify';
import { ensureDemoPayroll, grossOf, loadPayrollSettings, salariesOn } from '@/server/payroll/engine';
import {
   balances,
   closeRepaidLoans,
   flatInterest,
   lastFinalizedMonth,
   totalDue,
} from '@/server/payroll/loans';
import { loadRules } from '@/server/workforce/data';
import { assertHr, inOrg, nameOf, ownEmployeeId, type Viewer } from '../access';
import { createTRPCRouter, viewerProcedure } from '../trpc';

const id = z.number().int().positive();
const monthInput = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a month');
const taka = (n: number) => `BDT ${n.toLocaleString('en-IN')}`;
const nextMonth = (m: string) => {
   const [y, mo] = m.split('-').map(Number) as [number, number];
   return new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
};
const monthLabel = (m: string) =>
   new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });

/** Earliest month a newly approved loan can start deducting: this month, or after the last finalized payroll. */
async function earliestStart(orgId: number) {
   const rules = await loadRules(orgId);
   const thisMonth = localDate(new Date(), rules.timezone).slice(0, 7);
   const locked = await lastFinalizedMonth(orgId);
   return locked && locked >= thisMonth ? nextMonth(locked) : thisMonth;
}

/**
 * A loan whose borrower is in the viewer's company, or NOT_FOUND (ids from the browser are never
 * trusted on their own).
 */
async function loanInOrg(viewer: Pick<Viewer, 'orgId'>, loanId: number) {
   const [found] = await db
      .select({ loan })
      .from(loan)
      .innerJoin(employee, eq(employee.id, loan.employeeId))
      .where(and(eq(loan.id, loanId), inOrg(viewer)))
      .limit(1);
   if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'Loan not found' });
   return found.loan;
}

/** What an employee (of company `orgId`) may borrow right now. */
async function limitsFor(orgId: number, employeeId: number) {
   const rules = await loadRules(orgId);
   const today = localDate(new Date(), rules.timezone);
   const [settings, salaries, open, advanceMonth] = await Promise.all([
      loadPayrollSettings(orgId),
      salariesOn(orgId, today, [employeeId]),
      db
         .select({ kind: loan.kind, n: count() })
         .from(loan)
         .where(and(eq(loan.employeeId, employeeId), inArray(loan.status, ['pending', 'active'])))
         .groupBy(loan.kind),
      earliestStart(orgId),
   ]);
   const openOf = (kind: 'loan' | 'advance') => (open.find((o) => o.kind === kind)?.n ?? 0) > 0;
   const salary = salaries.get(employeeId);
   const gross = salary ? grossOf(salary) : null;
   return {
      enabled: settings.loanMaxMultiple > 0,
      gross,
      maxAmount: gross ? Math.floor((gross * settings.loanMaxMultiple) / 1000) * 1000 : 0,
      maxInstallments: settings.loanMaxInstallments,
      /** An instalment may take at most half of monthly gross. */
      maxInstallment: gross ? Math.floor(gross / 2) : 0,
      hasOpenLoan: openOf('loan'),
      /** Yearly flat interest on new loans, %. */
      interestPercent: settings.loanInterestPercent,
      advanceEnabled: settings.advanceMaxPercent > 0,
      advanceMaxPercent: settings.advanceMaxPercent,
      hasOpenAdvance: openOf('advance'),
      /** The payroll month an advance asked for now would be recovered from. */
      advanceMonth,
   };
}

const withBalance = async <T extends { id: number; amount: number; interest: number }>(rows: T[]) => {
   const bal = await balances(rows.map((r) => r.id));
   return rows.map((r) => {
      const b = bal.get(r.id) ?? { paid: 0, payrollCount: 0 };
      const total = totalDue(r);
      return {
         ...r,
         total,
         paid: b.paid,
         outstanding: Math.max(0, total - b.paid),
         /** Instalments taken by payroll so far. */
         installmentsPaid: b.payrollCount,
      };
   });
};

/** Salary loans: employees request, HR approves; payroll deducts the instalments. */
export const loanRouter = createTRPCRouter({
   /** Limits for the request form. */
   limits: viewerProcedure.query(async ({ ctx }) => limitsFor(ctx.viewer.orgId, ownEmployeeId(ctx.viewer))),

   /** The viewer's loans with balances and repayments. */
   mine: viewerProcedure.query(async ({ ctx }) => {
      const me = ownEmployeeId(ctx.viewer);
      await ensureDemoPayroll(ctx.viewer.orgId);
      const rows = await withBalance(
         await db.select().from(loan).where(eq(loan.employeeId, me)).orderBy(desc(loan.createdAt)),
      );
      const payments = rows.length
         ? await db
              .select()
              .from(loanRepayment)
              .where(
                 inArray(
                    loanRepayment.loanId,
                    rows.map((r) => r.id),
                 ),
              )
              .orderBy(asc(loanRepayment.createdAt))
         : [];
      return rows.map((r) => ({ ...r, repayments: payments.filter((p) => p.loanId === r.id) }));
   }),

   request: viewerProcedure
      .input(
         z.object({
            amount: z.number().int('Whole taka only').min(1000, 'At least BDT 1,000'),
            installments: z.number().int().min(1),
            reason: z.string().trim().min(5, 'Say what the loan is for').max(500),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         const me = ownEmployeeId(ctx.viewer);
         const lim = await limitsFor(ctx.viewer.orgId, me);
         if (!lim.enabled)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Salary loans are turned off.' });
         if (!lim.gross) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'Your salary isn’t set up yet. Ask HR first.',
            });
         }
         if (lim.hasOpenLoan) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'You already have a loan open. Repay it (or cancel the request) first.',
            });
         }
         if (input.amount > lim.maxAmount) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `You can borrow up to ${taka(lim.maxAmount)}.`,
            });
         }
         if (input.installments > lim.maxInstallments) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `Repay in at most ${lim.maxInstallments} monthly instalments.`,
            });
         }
         const interestRate = (await loadPayrollSettings(ctx.viewer.orgId)).loanInterestPercent;
         const interest = flatInterest(input.amount, interestRate, input.installments);
         const installmentAmount = Math.ceil((input.amount + interest) / input.installments);
         if (installmentAmount > lim.maxInstallment) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `Each instalment can be at most half your gross pay (${taka(lim.maxInstallment)}). Spread it over more months.`,
            });
         }
         const [row] = await db
            .insert(loan)
            .values({ employeeId: me, kind: 'loan', ...input, interestRate, interest, installmentAmount })
            .returning({ id: loan.id });
         await notify(await hrOf(ctx.viewer.orgId, ctx.viewer.userId), {
            orgId: ctx.viewer.orgId,
            kind: 'loan_requested',
            title: `${await nameOf(me)} asked for a salary loan`,
            body: `${taka(input.amount)} over ${input.installments} month${input.installments === 1 ? '' : 's'}${interest ? ` (+ ${taka(interest)} interest at ${interestRate}% a year)` : ''}. “${input.reason}”`,
            href: '/payroll?tab=loans',
         });
         return { id: row!.id, installmentAmount, interest };
      }),

   cancel: viewerProcedure.input(z.object({ id })).mutation(async ({ ctx, input }) => {
      const me = ownEmployeeId(ctx.viewer);
      const [row] = await db
         .update(loan)
         .set({ status: 'cancelled' })
         .where(and(eq(loan.id, input.id), eq(loan.employeeId, me), eq(loan.status, 'pending')))
         .returning({ id: loan.id });
      if (!row)
         throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Only your own pending requests can be cancelled.',
         });
      return { ok: true };
   }),

   /** Part of this month's salary early; deducted in full from the payroll month it's tied to. */
   requestAdvance: viewerProcedure
      .input(
         z.object({
            percent: z.number().int().min(1, 'At least 1%').max(100),
            reason: z.string().trim().min(5, 'Say what the advance is for').max(500),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         const me = ownEmployeeId(ctx.viewer);
         const lim = await limitsFor(ctx.viewer.orgId, me);
         if (!lim.advanceEnabled)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Salary advances are turned off.' });
         if (!lim.gross) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'Your salary isn’t set up yet. Ask HR first.',
            });
         }
         if (lim.hasOpenAdvance) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'You already have an advance open. It has to be recovered (or cancelled) first.',
            });
         }
         if (input.percent > lim.advanceMaxPercent) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `You can ask for up to ${lim.advanceMaxPercent}% of your salary.`,
            });
         }
         const amount = Math.floor((lim.gross * input.percent) / 100);
         const [row] = await db
            .insert(loan)
            .values({
               employeeId: me,
               kind: 'advance',
               percent: input.percent,
               amount,
               installments: 1,
               installmentAmount: amount,
               reason: input.reason,
            })
            .returning({ id: loan.id });
         await notify(await hrOf(ctx.viewer.orgId, ctx.viewer.userId), {
            orgId: ctx.viewer.orgId,
            kind: 'loan_requested',
            title: `${await nameOf(me)} asked for a salary advance`,
            body: `${input.percent}% of salary (${taka(amount)}), to be deducted from ${monthLabel(lim.advanceMonth)} pay. “${input.reason}”`,
            href: '/payroll?tab=loans',
         });
         return { id: row!.id, amount, month: lim.advanceMonth };
      }),

   /* ------------------------------------------------------------------ HR */

   /** Every loan (optionally by status) with balances. */
   list: viewerProcedure
      .input(
         z.object({ status: z.enum(['pending', 'active', 'rejected', 'cancelled', 'repaid']).optional() }),
      )
      .query(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Loans are managed by HR.');
         await ensureDemoPayroll(ctx.viewer.orgId);
         const borrower = alias(employee, 'borrower');
         const decider = alias(employee, 'decider');
         const where: SQL[] = [eq(borrower.organizationId, ctx.viewer.orgId)];
         if (input.status) where.push(eq(loan.status, input.status));
         const rows = await db
            .select({
               id: loan.id,
               employeeId: loan.employeeId,
               name: sql<string>`${borrower.firstName} || ' ' || ${borrower.lastName}`,
               code: borrower.employeeCode,
               designation: borrower.designation,
               department: borrower.department,
               kind: loan.kind,
               percent: loan.percent,
               amount: loan.amount,
               interestRate: loan.interestRate,
               interest: loan.interest,
               installments: loan.installments,
               installmentAmount: loan.installmentAmount,
               reason: loan.reason,
               status: loan.status,
               startMonth: loan.startMonth,
               decidedBy: sql<string | null>`${decider.firstName} || ' ' || ${decider.lastName}`,
               decidedAt: loan.decidedAt,
               decisionNote: loan.decisionNote,
               repaidAt: loan.repaidAt,
               rescheduledAt: loan.rescheduledAt,
               rescheduleNote: loan.rescheduleNote,
               createdAt: loan.createdAt,
            })
            .from(loan)
            .innerJoin(borrower, eq(borrower.id, loan.employeeId))
            .leftJoin(decider, eq(decider.id, loan.decidedById))
            .where(and(...where))
            .orderBy(
               sql`case ${loan.status} when 'pending' then 0 when 'active' then 1 else 2 end`,
               desc(loan.createdAt),
            );
         const gross = await salariesOn(
            ctx.viewer.orgId,
            localDate(new Date(), (await loadRules(ctx.viewer.orgId)).timezone),
            rows.map((r) => r.employeeId),
         );
         return {
            loans: (await withBalance(rows)).map((r) => {
               const s = gross.get(r.employeeId);
               return { ...r, gross: s ? grossOf(s) : null };
            }),
            earliestStart: await earliestStart(ctx.viewer.orgId),
         };
      }),

   /** One loan's repayments (HR, or the borrower). */
   repayments: viewerProcedure.input(z.object({ loanId: id })).query(async ({ ctx, input }) => {
      const row = await loanInOrg(ctx.viewer, input.loanId);
      if (!ctx.viewer.isHr && row.employeeId !== ctx.viewer.employeeId) {
         throw new TRPCError({ code: 'NOT_FOUND', message: 'Loan not found' });
      }
      return db
         .select()
         .from(loanRepayment)
         .where(eq(loanRepayment.loanId, row.id))
         .orderBy(asc(loanRepayment.createdAt));
   }),

   pendingCount: viewerProcedure.query(async ({ ctx }) => {
      if (!ctx.viewer.isHr) return 0;
      const [row] = await db
         .select({ n: count() })
         .from(loan)
         .innerJoin(employee, eq(employee.id, loan.employeeId))
         .where(and(eq(loan.status, 'pending'), inOrg(ctx.viewer)));
      return row?.n ?? 0;
   }),

   /** Approve (choosing the first repayment month) or reject a request. */
   decide: viewerProcedure
      .input(
         z.object({
            id,
            decision: z.enum(['approved', 'rejected']),
            startMonth: monthInput.optional(),
            note: z.string().trim().max(500).optional(),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can decide loans.');
         const req = await loanInOrg(ctx.viewer, input.id);
         if (req.employeeId === ctx.viewer.employeeId) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'You can’t approve your own loan.' });
         }
         if (req.status !== 'pending') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: `This loan is already ${req.status}.` });
         }
         let startMonth: string | null = null;
         if (input.decision === 'approved') {
            const earliest = await earliestStart(ctx.viewer.orgId);
            startMonth = input.startMonth ?? earliest;
            if (startMonth < earliest) {
               throw new TRPCError({
                  code: 'BAD_REQUEST',
                  message: `Repayment can start from ${monthLabel(earliest)} at the earliest (earlier payroll is finalized).`,
               });
            }
         }
         const [done] = await db
            .update(loan)
            .set({
               status: input.decision === 'approved' ? 'active' : 'rejected',
               startMonth,
               decidedById: ctx.viewer.employeeId,
               decidedAt: new Date(),
               decisionNote: input.note || null,
            })
            .where(and(eq(loan.id, req.id), eq(loan.status, 'pending')))
            .returning({ id: loan.id });
         if (!done)
            throw new TRPCError({ code: 'CONFLICT', message: 'Someone else just decided this loan.' });
         const borrower = (await usersOfEmployees([req.employeeId])).get(req.employeeId);
         if (borrower) {
            await notify([borrower], {
               orgId: ctx.viewer.orgId,
               kind: 'loan_decided',
               title: `Your salary ${req.kind === 'advance' ? 'advance' : 'loan'} of ${taka(req.amount)} was ${input.decision}`,
               body:
                  input.decision === 'approved'
                     ? `${
                          req.kind === 'advance'
                             ? `It will be deducted from your ${monthLabel(startMonth!)} pay.`
                             : `${taka(req.installmentAmount)} a month from your ${monthLabel(startMonth!)} pay.`
                       }${input.note ? ` “${input.note}”` : ''}`
                     : input.note
                       ? `“${input.note}”`
                       : null,
               href: '/payroll?tab=loans',
            });
         }
         return { ok: true };
      }),

   /**
    * HR changes how an approved loan or advance is repaid: spread what's left over a new number of
    * months, and/or move the next deduction later (a payment holiday). The agreed interest stays.
    */
   reschedule: viewerProcedure
      .input(
         z.object({
            loanId: id,
            remainingInstallments: z.number().int().min(1).max(60),
            nextMonth: monthInput.optional(),
            note: z.string().trim().min(3, 'Say why the plan changed').max(300),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can change a repayment plan.');
         const row = await loanInOrg(ctx.viewer, input.loanId);
         if (row.status !== 'active') {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: 'Only an active loan or advance can be changed.',
            });
         }
         if (row.employeeId === ctx.viewer.employeeId) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'You can’t change your own repayment plan.' });
         }
         const b = (await balances([row.id])).get(row.id) ?? { paid: 0, payrollCount: 0 };
         const outstanding = totalDue(row) - b.paid;
         if (outstanding <= 0)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Nothing is left to repay.' });
         const earliest = await earliestStart(ctx.viewer.orgId);
         if (input.nextMonth && input.nextMonth < earliest) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `The next deduction can be ${monthLabel(earliest)} at the earliest (earlier payroll is finalized).`,
            });
         }
         const installmentAmount = Math.ceil(outstanding / input.remainingInstallments);
         // A chosen month applies as is (later = payment holiday, earlier = resume sooner); it can't
         // reach back into finalized payroll because of the check above.
         const startMonth = input.nextMonth ?? row.startMonth;
         await db
            .update(loan)
            .set({
               installmentAmount,
               installments: b.payrollCount + input.remainingInstallments,
               startMonth,
               rescheduledAt: new Date(),
               rescheduleNote: input.note,
            })
            .where(eq(loan.id, row.id));
         const borrower = (await usersOfEmployees([row.employeeId])).get(row.employeeId);
         if (borrower) {
            await notify([borrower], {
               orgId: ctx.viewer.orgId,
               kind: 'loan_decided',
               title: `HR changed your ${row.kind === 'advance' ? 'advance' : 'loan'} repayment plan`,
               body: `${taka(outstanding)} left: ${taka(installmentAmount)} a month for ${input.remainingInstallments} month${input.remainingInstallments === 1 ? '' : 's'}${startMonth ? `, from ${monthLabel(startMonth)} pay` : ''}. “${input.note}”`,
               href: '/payroll?tab=loans',
            });
         }
         return { ok: true, installmentAmount, startMonth };
      }),

   /** HR records money paid back outside payroll (cash, bank transfer, early settlement). */
   recordRepayment: viewerProcedure
      .input(
         z.object({
            loanId: id,
            amount: z.number().int('Whole taka only').min(1),
            note: z.string().trim().min(3, 'Say how it was paid').max(200),
         }),
      )
      .mutation(async ({ ctx, input }) => {
         assertHr(ctx.viewer, 'Only HR can record repayments.');
         const row = await loanInOrg(ctx.viewer, input.loanId);
         if (row.status !== 'active') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only an active loan can be repaid.' });
         }
         const paid = (await balances([row.id])).get(row.id)?.paid ?? 0;
         if (input.amount > totalDue(row) - paid) {
            throw new TRPCError({
               code: 'BAD_REQUEST',
               message: `Only ${taka(totalDue(row) - paid)} is left on this loan.`,
            });
         }
         await db.insert(loanRepayment).values({
            loanId: row.id,
            amount: input.amount,
            source: 'manual',
            note: input.note,
            recordedById: ctx.viewer.employeeId,
         });
         const repaid = await closeRepaidLoans([row.id]);
         if (repaid.length) {
            const borrower = (await usersOfEmployees([row.employeeId])).get(row.employeeId);
            if (borrower) {
               await notify([borrower], {
                  orgId: ctx.viewer.orgId,
                  kind: 'loan_repaid',
                  title: `Your salary ${row.kind === 'advance' ? 'advance' : 'loan'} is fully repaid`,
                  body: `${taka(totalDue(row))}, settled: ${input.note}`,
                  href: '/payroll?tab=loans',
               });
            }
         }
         return { ok: true, repaid: repaid.length > 0 };
      }),
});
