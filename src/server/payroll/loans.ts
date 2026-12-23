import 'server-only';
import { and, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import { db } from '@/server/db';
import { employee, loan, loanRepayment, payrollRun } from '@/server/db/schema';

type Db = typeof db;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** What the borrower repays in total: principal plus the agreed interest. */
export const totalDue = (l: { amount: number; interest: number }) => l.amount + l.interest;

/** Flat interest: principal × yearly rate × months ÷ 12, in whole taka. */
export const flatInterest = (principal: number, yearlyPercent: number, months: number) =>
   Math.round((principal * yearlyPercent * months) / 1200);

/** Paid so far, what's left and how many payroll instalments were taken, per loan. */
export async function balances(loanIds: number[], q: Db | Tx = db) {
   const out = new Map<number, { paid: number; payrollCount: number }>();
   if (!loanIds.length) return out;
   const rows = await q
      .select({
         loanId: loanRepayment.loanId,
         paid: sql<number>`coalesce(sum(${loanRepayment.amount}), 0)::int`,
         payrollCount: sql<number>`count(*) filter (where ${loanRepayment.source} = 'payroll')::int`,
      })
      .from(loanRepayment)
      .where(inArray(loanRepayment.loanId, loanIds))
      .groupBy(loanRepayment.loanId);
   for (const r of rows) out.set(r.loanId, { paid: r.paid, payrollCount: r.payrollCount });
   return out;
}

/**
 * The instalment each employee owes in `month`: active loans whose repayment has started, at most
 * the regular instalment and never more than what's left.
 */
export async function installmentsDue(orgId: number, month: string, q: Db | Tx = db) {
   const active = (
      await q
         .select({ loan })
         .from(loan)
         .innerJoin(employee, eq(employee.id, loan.employeeId))
         .where(
            and(eq(employee.organizationId, orgId), eq(loan.status, 'active'), lte(loan.startMonth, month)),
         )
   ).map((r) => r.loan);
   const bal = await balances(
      active.map((l) => l.id),
      q,
   );
   const due = new Map<number, { loanId: number; label: string; amount: number; detail: string }[]>();
   for (const l of active) {
      const b = bal.get(l.id) ?? { paid: 0, payrollCount: 0 };
      const left = totalDue(l) - b.paid;
      if (left <= 0) continue;
      const amount = Math.min(l.installmentAmount, left);
      const list = due.get(l.employeeId) ?? [];
      list.push(
         l.kind === 'advance'
            ? {
                 loanId: l.id,
                 label: 'Salary advance',
                 amount,
                 detail:
                    l.installments > 1
                       ? `Part ${Math.min(b.payrollCount + 1, l.installments)} of ${l.installments} · BDT ${(left - amount).toLocaleString('en-IN')} left after this`
                       : l.percent
                         ? `${l.percent}% of salary, paid in advance`
                         : 'Paid in advance',
              }
            : {
                 loanId: l.id,
                 label: 'Loan repayment',
                 amount,
                 detail: `Instalment ${Math.min(b.payrollCount + 1, l.installments)} of ${l.installments} · BDT ${(left - amount).toLocaleString('en-IN')} left after this`,
              },
      );
      // Advances are recovered before loan instalments.
      list.sort((x, y) => Number(y.label === 'Salary advance') - Number(x.label === 'Salary advance'));
      due.set(l.employeeId, list);
   }
   return due;
}

/** Loans paid off in full become "repaid". Returns them (to notify the borrowers). */
export async function closeRepaidLoans(loanIds: number[], q: Db | Tx = db) {
   if (!loanIds.length) return [];
   const rows = await q
      .select()
      .from(loan)
      .where(and(inArray(loan.id, loanIds), eq(loan.status, 'active')));
   const bal = await balances(
      rows.map((r) => r.id),
      q,
   );
   const done = rows.filter((r) => (bal.get(r.id)?.paid ?? 0) >= totalDue(r));
   if (done.length) {
      await q
         .update(loan)
         .set({ status: 'repaid', repaidAt: new Date() })
         .where(
            inArray(
               loan.id,
               done.map((d) => d.id),
            ),
         );
   }
   return done;
}

/** A company's latest finalized payroll month, if any: loans can only start deducting after it. */
export async function lastFinalizedMonth(orgId: number) {
   const [row] = await db
      .select({ month: payrollRun.month })
      .from(payrollRun)
      .where(and(eq(payrollRun.organizationId, orgId), eq(payrollRun.status, 'finalized')))
      .orderBy(desc(payrollRun.month))
      .limit(1);
   return row?.month ?? null;
}
