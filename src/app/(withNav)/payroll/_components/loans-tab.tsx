'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
   CalendarClock,
   Check,
   ChevronDown,
   ChevronUp,
   HandCoins,
   History,
   Loader2,
   MoreHorizontal,
   Plus,
   Wallet,
   X,
} from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { MonthPicker } from '@/components/ui/date-picker';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetFooter,
   SheetHeader,
   SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatDate } from '@/lib/format';
import { monthName, taka } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Status = 'pending' | 'active' | 'rejected' | 'cancelled' | 'repaid';
type MyLoan = RouterOutputs['loan']['mine'][number];
type AdminLoan = RouterOutputs['loan']['list']['loans'][number];
type Repayment = RouterOutputs['loan']['repayments'][number];

const STATUS: Record<Status, { label: string; tone: string }> = {
   pending: { label: 'Pending', tone: 'bg-highlight/18 text-warning' },
   active: { label: 'Repaying', tone: 'bg-primary/12 text-primary' },
   repaid: { label: 'Repaid', tone: 'bg-success/12 text-success' },
   rejected: { label: 'Rejected', tone: 'bg-destructive/12 text-destructive' },
   cancelled: { label: 'Cancelled', tone: 'bg-muted text-muted-foreground' },
};

function StatusBadge({ status }: { status: Status }) {
   return <Badge className={cn('rounded-full border-0', STATUS[status].tone)}>{STATUS[status].label}</Badge>;
}

function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () =>
      Promise.all(
         [trpc.loan, trpc.payroll, trpc.notification].map((r) =>
            queryClient.invalidateQueries({ queryKey: r.pathKey() }),
         ),
      );
}

function Progress({ paid, total }: { paid: number; total: number }) {
   const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
   return (
      <div className='flex flex-col gap-1'>
         <div className='h-1.5 overflow-hidden rounded-full bg-muted'>
            <div className='h-full rounded-full bg-primary' style={{ width: `${pct}%` }} />
         </div>
         <p className='text-xs text-muted-foreground'>
            {taka(paid)} of {taka(total)} · {taka(Math.max(0, total - paid))} left
         </p>
      </div>
   );
}

function RepaymentList({ rows }: { rows: Repayment[] }) {
   if (!rows.length) return <p className='text-sm text-muted-foreground'>No repayments yet.</p>;
   return (
      <ul className='divide-y rounded-xl border text-sm'>
         {rows.map((r) => (
            <li key={r.id} className='flex items-start justify-between gap-3 px-3 py-2'>
               <span>
                  <span className='block font-medium'>
                     {r.source === 'payroll' && r.month
                        ? `${monthName(r.month)} payroll`
                        : 'Manual repayment'}
                  </span>
                  <span className='block text-xs text-muted-foreground'>
                     {formatDate(r.createdAt)}
                     {r.note ? ` · ${r.note}` : ''}
                  </span>
               </span>
               <span className='font-semibold tabular-nums'>{taka(r.amount)}</span>
            </li>
         ))}
      </ul>
   );
}

/** Flat interest, the same formula as the server: principal × yearly % × months ÷ 1200. */
const flatInterest = (principal: number, yearlyPercent: number, months: number) =>
   Math.round((principal * yearlyPercent * months) / 1200);

type LoanTerms = {
   kind: 'loan' | 'advance';
   interest: number;
   interestRate: number;
   installments: number;
   installmentsPaid: number;
   status: Status;
   rescheduledAt: Date | string | null;
   rescheduleNote: string | null;
};

/** "+ ৳1,500 interest (5% a year)" when the loan carries interest. */
function InterestLine({ loan, className }: { loan: LoanTerms; className?: string }) {
   if (loan.kind !== 'loan' || loan.interest <= 0) return null;
   return (
      <span className={cn('block text-xs text-muted-foreground', className)}>
         + {taka(loan.interest)} interest ({loan.interestRate}% a year)
      </span>
   );
}

/** "Instalment 3 of 6" while a loan is being repaid. */
const instalmentText = (loan: LoanTerms) =>
   loan.status === 'active' && loan.installments > 1
      ? `Instalment ${Math.min(loan.installmentsPaid + 1, loan.installments)} of ${loan.installments}`
      : null;

function PlanChanged({ loan }: { loan: LoanTerms }) {
   if (!loan.rescheduledAt) return null;
   return (
      <p className='text-xs text-muted-foreground'>
         Plan changed {formatDate(loan.rescheduledAt)}
         {loan.rescheduleNote ? `: “${loan.rescheduleNote}”` : ''}
      </p>
   );
}

/** Plain-label look for form labels (FormLabel defaults to a small muted style). */
const FIELD_LABEL = 'text-sm leading-none font-medium text-foreground data-[error=true]:text-destructive';

/** A whole number typed into a text/number input ('' stays invalid unless optional). */
const wholeNumber = (message: string) => z.string().trim().regex(/^\d+$/, message);

/* ---------------------------------------------------------------------------------------------- */
/* Employee                                                                                        */
/* ---------------------------------------------------------------------------------------------- */

type Limits = RouterOutputs['loan']['limits'];

/** Mirrors `loan.request` on the server, with the employee's own limits. */
const loanSchema = (l: Limits | undefined) =>
   z
      .object({
         amount: wholeNumber('Whole taka only')
            .refine((v) => Number(v) >= 1000, 'At least BDT 1,000')
            .refine(
               (v) => !l || Number(v) <= l.maxAmount,
               l ? `You can borrow up to ${taka(l.maxAmount)}.` : '',
            ),
         installments: wholeNumber('Whole months only')
            .refine((v) => Number(v) >= 1, 'At least 1 instalment')
            .refine(
               (v) => !l || Number(v) <= l.maxInstallments,
               l ? `Repay in at most ${l.maxInstallments} instalments.` : '',
            ),
         reason: z.string().trim().min(5, 'Say what the loan is for').max(500),
      })
      .refine(
         (v) => {
            if (!l) return true;
            const amount = Number(v.amount);
            const n = Number(v.installments);
            if (!n) return true;
            return Math.ceil((amount + flatInterest(amount, l.interestPercent, n)) / n) <= l.maxInstallment;
         },
         {
            path: ['installments'],
            message: l
               ? `Each instalment can be at most ${taka(l.maxInstallment)}; spread it over more months.`
               : '',
         },
      );
type LoanValues = z.infer<ReturnType<typeof loanSchema>>;

function RequestSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const limits = useQuery(trpc.loan.limits.queryOptions());
   const l = limits.data;
   const form = useForm<LoanValues>({
      resolver: zodResolver(loanSchema(l)),
      mode: 'onChange',
      defaultValues: { amount: '', installments: '', reason: '' },
   });
   const request = useMutation(
      trpc.loan.request.mutationOptions({
         onSuccess: (r) => {
            toast.success(
               r.interest > 0
                  ? `Loan request sent to HR (includes ${taka(r.interest)} interest)`
                  : 'Loan request sent to HR',
            );
            void refresh();
            form.reset();
            onOpenChange(false);
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const amountN = Number(form.watch('amount'));
   const n = Number(form.watch('installments'));
   const valid = Number.isInteger(amountN) && amountN > 0 && Number.isInteger(n) && n > 0;
   const rate = l?.interestPercent ?? 0;
   const interest = valid ? flatInterest(amountN, rate, n) : 0;
   const total = amountN + interest;
   const perMonth = valid ? Math.ceil(total / n) : 0;
   const tooMuch = !!l && valid && amountN > l.maxAmount;
   const tooLong = !!l && valid && n > l.maxInstallments;
   const tooSteep = !!l && valid && perMonth > l.maxInstallment;

   return (
      <Sheet open={open} onOpenChange={onOpenChange}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>Request a salary loan</SheetTitle>
               <SheetDescription>
                  HR approves it; the instalments are then taken from your monthly pay.
               </SheetDescription>
            </SheetHeader>
            <Form {...form}>
               <form
                  id='loan-form'
                  className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
                  onSubmit={form.handleSubmit((v) =>
                     request.mutate({
                        amount: Number(v.amount),
                        installments: Number(v.installments),
                        reason: v.reason,
                     }),
                  )}
               >
                  {l && (
                     <p className='rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'>
                        You can borrow up to <strong className='text-foreground'>{taka(l.maxAmount)}</strong>,
                        over at most {l.maxInstallments} months; each instalment is at most half your gross
                        pay ({taka(l.maxInstallment)}).{' '}
                        {l.interestPercent > 0
                           ? `Loans carry ${l.interestPercent}% interest a year, charged flat on the amount borrowed.`
                           : 'Loans are interest-free.'}
                     </p>
                  )}
                  <div className='grid grid-cols-2 gap-4'>
                     <FormField
                        control={form.control}
                        name='amount'
                        render={({ field }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel htmlFor='loan-amount' className={FIELD_LABEL}>
                                 Amount (BDT)
                              </FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    id='loan-amount'
                                    type='number'
                                    min={1000}
                                    step={1000}
                                    max={l?.maxAmount}
                                 />
                              </FormControl>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='installments'
                        render={({ field }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel htmlFor='loan-installments' className={FIELD_LABEL}>
                                 Monthly instalments
                              </FormLabel>
                              <FormControl>
                                 <Input
                                    {...field}
                                    id='loan-installments'
                                    type='number'
                                    min={1}
                                    max={l?.maxInstallments}
                                 />
                              </FormControl>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                  </div>
                  {valid && (
                     <div
                        className={cn(
                           'rounded-xl px-4 py-3 text-sm',
                           tooMuch || tooLong || tooSteep
                              ? 'bg-destructive/10 text-destructive'
                              : 'bg-accent text-accent-foreground',
                        )}
                     >
                        <p className='font-semibold'>
                           {taka(perMonth)} a month for {n} month{n === 1 ? '' : 's'}
                        </p>
                        <p>
                           {rate > 0
                              ? `Interest at ${rate}% a year: ${taka(interest)} · Total to repay ${taka(total)}`
                              : 'Interest-free'}
                        </p>
                     </div>
                  )}
                  <FormField
                     control={form.control}
                     name='reason'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='loan-reason' className={FIELD_LABEL}>
                              What is it for?
                           </FormLabel>
                           <FormControl>
                              <Textarea
                                 {...field}
                                 id='loan-reason'
                                 rows={3}
                                 placeholder='e.g. Medical treatment for my father'
                              />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={() => onOpenChange(false)}>
                  Cancel
               </Button>
               <Button
                  type='submit'
                  form='loan-form'
                  disabled={request.isPending || tooMuch || tooLong || tooSteep}
               >
                  {request.isPending && <Loader2 className='animate-spin' />}
                  Send to HR
               </Button>
            </SheetFooter>
         </SheetContent>
      </Sheet>
   );
}

/** Mirrors `loan.requestAdvance`: 1 % up to the company's limit, and a reason. */
const advanceSchema = (max: number) =>
   z.object({
      percent: wholeNumber('Whole percent only')
         .refine((v) => Number(v) >= 1, 'At least 1%')
         .refine((v) => Number(v) <= max, `You can ask for up to ${max}% of your salary.`),
      reason: z.string().trim().min(5, 'Say what the advance is for').max(500),
   });
type AdvanceValues = z.infer<ReturnType<typeof advanceSchema>>;

function AdvanceSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const limits = useQuery(trpc.loan.limits.queryOptions());
   const l = limits.data;
   const max = l?.advanceMaxPercent ?? 0;
   const form = useForm<AdvanceValues>({
      resolver: zodResolver(advanceSchema(max)),
      mode: 'onChange',
      defaultValues: { percent: '', reason: '' },
   });
   const request = useMutation(
      trpc.loan.requestAdvance.mutationOptions({
         onSuccess: (r) => {
            toast.success(
               `Advance of ${taka(r.amount)} requested, to be deducted from your ${monthName(r.month)} pay`,
            );
            void refresh();
            form.reset();
            onOpenChange(false);
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const pct = Number(form.watch('percent'));
   const valid = Number.isInteger(pct) && pct >= 1;
   const tooMuch = valid && pct > max;
   const amount = valid && l?.gross ? Math.floor((l.gross * pct) / 100) : 0;
   const chips = [...new Set([10, 25, 50, max].filter((c) => c >= 1 && c <= max))].toSorted((a, b) => a - b);

   return (
      <Sheet open={open} onOpenChange={onOpenChange}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>Ask for a salary advance</SheetTitle>
               <SheetDescription>
                  Get part of your salary early. HR approves it, and it’s deducted in full from that month’s
                  pay.
               </SheetDescription>
            </SheetHeader>
            <Form {...form}>
               <form
                  id='advance-form'
                  className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
                  onSubmit={form.handleSubmit((v) =>
                     request.mutate({ percent: Number(v.percent), reason: v.reason }),
                  )}
               >
                  {l && (
                     <p className='rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'>
                        You can ask for up to <strong className='text-foreground'>{max}%</strong> of your
                        monthly gross{l.gross ? ` (${taka(Math.floor((l.gross * max) / 100))})` : ''}.
                     </p>
                  )}
                  <FormField
                     control={form.control}
                     name='percent'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='advance-percent' className={FIELD_LABEL}>
                              Percentage of salary
                           </FormLabel>
                           <FormControl>
                              <Input
                                 {...field}
                                 id='advance-percent'
                                 type='number'
                                 min={1}
                                 max={max || undefined}
                              />
                           </FormControl>
                           {chips.length > 0 && (
                              <div className='flex flex-wrap gap-2 pt-1'>
                                 {chips.map((c) => (
                                    <button
                                       key={c}
                                       type='button'
                                       aria-pressed={pct === c}
                                       onClick={() =>
                                          form.setValue('percent', String(c), {
                                             shouldValidate: true,
                                             shouldDirty: true,
                                          })
                                       }
                                       className={cn(
                                          'h-8 rounded-full border px-3 text-sm font-medium transition-colors',
                                          pct === c
                                             ? 'border-primary bg-primary text-primary-foreground'
                                             : 'bg-card text-muted-foreground hover:bg-muted',
                                       )}
                                    >
                                       {c}%
                                    </button>
                                 ))}
                              </div>
                           )}
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
                  {valid && l?.gross && (
                     <div
                        className={cn(
                           'rounded-xl px-4 py-3 text-sm',
                           tooMuch
                              ? 'bg-destructive/10 text-destructive'
                              : 'bg-accent text-accent-foreground',
                        )}
                     >
                        <p className='font-semibold'>
                           {taka(amount)} ({pct}% of {taka(l.gross)})
                        </p>
                        <p>
                           {tooMuch
                              ? `That’s more than the ${max}% you can ask for.`
                              : `Deducted in full from your ${monthName(l.advanceMonth)} pay.`}
                        </p>
                     </div>
                  )}
                  <FormField
                     control={form.control}
                     name='reason'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='advance-reason' className={FIELD_LABEL}>
                              What do you need it for?
                           </FormLabel>
                           <FormControl>
                              <Textarea
                                 {...field}
                                 id='advance-reason'
                                 rows={3}
                                 placeholder='e.g. Urgent house repair'
                              />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={() => onOpenChange(false)}>
                  Cancel
               </Button>
               <Button type='submit' form='advance-form' disabled={request.isPending || tooMuch}>
                  {request.isPending && <Loader2 className='animate-spin' />}
                  Send to HR
               </Button>
            </SheetFooter>
         </SheetContent>
      </Sheet>
   );
}

function MyLoanCard({ loan }: { loan: MyLoan }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [open, setOpen] = useState(false);
   const cancel = useMutation(
      trpc.loan.cancel.mutationOptions({
         onSuccess: () => {
            toast.success('Request cancelled');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const showProgress = loan.status === 'active' || loan.status === 'repaid';
   return (
      <Card className='gap-4 rounded-2xl p-5 shadow-soft ring-border'>
         <div className='flex flex-wrap items-start justify-between gap-3'>
            <div>
               <p className='text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
                  {loan.kind === 'advance' ? `Salary advance · ${loan.percent ?? ''}%` : 'Salary loan'}
               </p>
               <p className='text-2xl font-extrabold tabular-nums'>{taka(loan.amount)}</p>
               <InterestLine loan={loan} className='-mt-0.5 mb-0.5' />
               <p className='text-sm text-muted-foreground'>
                  {loan.kind === 'advance' ? (
                     loan.startMonth ? (
                        `Deducted from ${monthName(loan.startMonth)} pay`
                     ) : (
                        'To be deducted from your pay once approved'
                     )
                  ) : (
                     <>
                        {taka(loan.installmentAmount)} × {loan.installments} month
                        {loan.installments === 1 ? '' : 's'}
                        {loan.startMonth && ` · from ${monthName(loan.startMonth)} pay`}
                        {instalmentText(loan) && ` · ${instalmentText(loan)}`}
                     </>
                  )}
               </p>
            </div>
            <div className='flex items-center gap-2'>
               <StatusBadge status={loan.status} />
               {loan.status === 'pending' && (
                  <Button
                     variant='ghost'
                     size='sm'
                     className='rounded-full text-destructive'
                     disabled={cancel.isPending}
                     onClick={() => cancel.mutate({ id: loan.id })}
                  >
                     Cancel
                  </Button>
               )}
            </div>
         </div>
         <p className='text-sm'>“{loan.reason}”</p>
         {loan.decisionNote && (
            <p className='rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground'>
               HR: “{loan.decisionNote}”
            </p>
         )}
         <PlanChanged loan={loan} />
         {showProgress && <Progress paid={loan.paid} total={loan.total} />}
         {showProgress && (
            <div>
               <Button
                  variant='ghost'
                  size='sm'
                  className='-ml-2 rounded-full'
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
               >
                  {open ? <ChevronUp /> : <ChevronDown />}
                  Repayments ({loan.repayments.length})
               </Button>
               {open && (
                  <div className='mt-2'>
                     <RepaymentList rows={loan.repayments} />
                  </div>
               )}
            </div>
         )}
      </Card>
   );
}

export function MyLoans() {
   const trpc = useTRPC();
   const limits = useQuery(trpc.loan.limits.queryOptions());
   const mine = useQuery(trpc.loan.mine.queryOptions());
   const [requesting, setRequesting] = useState(false);
   const [advancing, setAdvancing] = useState(false);
   const l = limits.data;
   const blocked = !l
      ? 'Loading…'
      : !l.enabled
        ? 'Salary loans are turned off.'
        : l.gross === null
          ? 'Your salary isn’t set up yet; ask HR.'
          : l.hasOpenLoan
            ? 'You already have a loan open.'
            : null;
   const advanceBlocked = !l
      ? 'Loading…'
      : !l.advanceEnabled
        ? 'Salary advances are turned off.'
        : l.gross === null
          ? 'Your salary isn’t set up yet; ask HR.'
          : l.hasOpenAdvance
            ? 'You already have an advance open.'
            : null;
   const note = [blocked, advanceBlocked].filter((b) => b && b !== 'Loading…');

   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-sm text-muted-foreground'>
               Borrow against your salary and repay it monthly, or get part of this month’s salary early.
            </p>
            <span className='flex flex-wrap items-center justify-end gap-2'>
               {l && note.length > 0 && (
                  <span className='text-xs text-muted-foreground'>{[...new Set(note)].join(' ')}</span>
               )}
               <Button
                  variant='outline'
                  className='rounded-full'
                  disabled={!!advanceBlocked}
                  onClick={() => setAdvancing(true)}
               >
                  <Wallet />
                  Ask for an advance
               </Button>
               <Button className='rounded-full' disabled={!!blocked} onClick={() => setRequesting(true)}>
                  <Plus />
                  Request a loan
               </Button>
            </span>
         </div>
         {!mine.data ? (
            <Skeleton className='h-40 rounded-2xl' />
         ) : mine.data.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No loans or advances</EmptyTitle>
                  <EmptyDescription>
                     A salary loan is repaid in monthly instalments; an advance is part of your salary paid
                     early and deducted in one go. HR approves both, and payroll takes the repayments.
                  </EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <div className='grid gap-4 lg:grid-cols-2'>
               {mine.data.map((loan) => (
                  <MyLoanCard key={loan.id} loan={loan} />
               ))}
            </div>
         )}
         <RequestSheet open={requesting} onOpenChange={setRequesting} />
         <AdvanceSheet open={advancing} onOpenChange={setAdvancing} />
      </div>
   );
}

/* ---------------------------------------------------------------------------------------------- */
/* HR                                                                                              */
/* ---------------------------------------------------------------------------------------------- */

/** Mirrors `loan.decide`: an approval needs a start month no earlier than `earliestStart`. */
const decideSchema = (approving: boolean, earliestStart: string) =>
   z.object({
      startMonth: approving
         ? z
              .string()
              .min(1, 'Pick the month')
              .refine((v) => v >= earliestStart, `${monthName(earliestStart)} at the earliest.`)
         : z.string(),
      note: z.string().trim().max(500),
   });
type DecideValues = z.infer<ReturnType<typeof decideSchema>>;

function DecideDialog({
   loan,
   decision,
   earliestStart,
   onClose,
}: {
   loan: AdminLoan;
   decision: 'approved' | 'rejected';
   earliestStart: string;
   onClose: () => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const advance = loan.kind === 'advance';
   const noun = advance ? 'salary advance' : 'loan';
   const form = useForm<DecideValues>({
      resolver: zodResolver(decideSchema(decision === 'approved', earliestStart)),
      mode: 'onChange',
      defaultValues: { startMonth: earliestStart, note: '' },
   });
   const decide = useMutation(
      trpc.loan.decide.mutationOptions({
         onSuccess: () => {
            toast.success(`${noun[0]!.toUpperCase()}${noun.slice(1)} ${decision}`);
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>
                  {decision === 'approved' ? 'Approve' : 'Reject'} {loan.name}’s {noun}?
               </DialogTitle>
               <DialogDescription>
                  {advance
                     ? `${taka(loan.amount)} (${loan.percent ?? ''}% of salary), recovered in one go.`
                     : `${taka(loan.amount)}${loan.interest > 0 ? ` + ${taka(loan.interest)} interest (${loan.interestRate}% a year)` : ''} as ${loan.installments} × ${taka(loan.installmentAmount)}.`}{' '}
                  “{loan.reason}”
               </DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  id='decide-form'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit((v) =>
                     decide.mutate({
                        id: loan.id,
                        decision,
                        startMonth: decision === 'approved' ? v.startMonth : undefined,
                        note: v.note || undefined,
                     }),
                  )}
               >
                  {decision === 'approved' && (
                     <FormField
                        control={form.control}
                        name='startMonth'
                        render={({ field, fieldState }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel htmlFor='loan-start' className={FIELD_LABEL}>
                                 {advance
                                    ? 'Recover from the payroll of'
                                    : 'First instalment from the payroll of'}
                              </FormLabel>
                              <MonthPicker
                                 id='loan-start'
                                 min={earliestStart}
                                 value={field.value}
                                 onChange={field.onChange}
                                 onBlur={field.onBlur}
                                 invalid={!!fieldState.error}
                              />
                              <p className='text-xs text-muted-foreground'>
                                 Earliest: {monthName(earliestStart)} (earlier payrolls are finalized).
                              </p>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                  )}
                  <FormField
                     control={form.control}
                     name='note'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='loan-note' className={FIELD_LABEL}>
                              Note {decision === 'rejected' ? '(recommended)' : '(optional)'}
                           </FormLabel>
                           <FormControl>
                              <Textarea {...field} id='loan-note' rows={3} />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <DialogFooter>
               <Button variant='outline' onClick={onClose}>
                  Back
               </Button>
               <Button
                  type='submit'
                  form='decide-form'
                  variant={decision === 'rejected' ? 'destructive' : 'default'}
                  disabled={decide.isPending || !form.formState.isValid}
               >
                  {decide.isPending && <Loader2 className='animate-spin' />}
                  {decision === 'approved' ? 'Approve' : 'Reject'}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

/** Mirrors `loan.recordRepayment`: whole taka, at most what's left, and how it was paid. */
const repaySchema = (outstanding: number) =>
   z.object({
      amount: wholeNumber('Whole taka only')
         .refine((v) => Number(v) >= 1, 'Enter the amount')
         .refine((v) => Number(v) <= outstanding, `More than the ${taka(outstanding)} left.`),
      note: z.string().trim().min(3, 'Say how it was paid').max(200),
   });
type RepayValues = z.infer<ReturnType<typeof repaySchema>>;

function RepayDialog({ loan, onClose }: { loan: AdminLoan; onClose: () => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const form = useForm<RepayValues>({
      resolver: zodResolver(repaySchema(loan.outstanding)),
      mode: 'onChange',
      defaultValues: { amount: '', note: '' },
   });
   const record = useMutation(
      trpc.loan.recordRepayment.mutationOptions({
         onSuccess: (r) => {
            toast.success(r.repaid ? 'Repayment recorded: the loan is fully repaid' : 'Repayment recorded');
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>Record a repayment</DialogTitle>
               <DialogDescription>
                  Money {loan.name} paid back outside payroll. {taka(loan.outstanding)} is left on this loan.
               </DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  id='repay-form'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit((v) =>
                     record.mutate({ loanId: loan.id, amount: Number(v.amount), note: v.note }),
                  )}
               >
                  <FormField
                     control={form.control}
                     name='amount'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='repay-amount' className={FIELD_LABEL}>
                              Amount (BDT)
                           </FormLabel>
                           <div className='flex gap-2'>
                              <FormControl>
                                 <Input
                                    {...field}
                                    id='repay-amount'
                                    type='number'
                                    min={1}
                                    max={loan.outstanding}
                                 />
                              </FormControl>
                              <Button
                                 type='button'
                                 variant='outline'
                                 className='shrink-0'
                                 onClick={() =>
                                    form.setValue('amount', String(loan.outstanding), {
                                       shouldValidate: true,
                                       shouldDirty: true,
                                    })
                                 }
                              >
                                 Full balance
                              </Button>
                           </div>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='note'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='repay-note' className={FIELD_LABEL}>
                              How was it paid?
                           </FormLabel>
                           <FormControl>
                              <Input {...field} id='repay-note' placeholder='e.g. Cash, early settlement' />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <DialogFooter>
               <Button variant='outline' onClick={onClose}>
                  Back
               </Button>
               <Button type='submit' form='repay-form' disabled={record.isPending || !form.formState.isValid}>
                  {record.isPending && <Loader2 className='animate-spin' />}
                  Record repayment
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

/** Mirrors `loan.reschedule`: 1–60 months, an optional later start, and a reason. */
const planSchema = (earliestStart: string) =>
   z.object({
      months: wholeNumber('Whole months only').refine(
         (v) => Number(v) >= 1 && Number(v) <= 60,
         'Between 1 and 60 months',
      ),
      next: z
         .string()
         .refine((v) => !v || v >= earliestStart, `${monthName(earliestStart)} at the earliest.`),
      note: z.string().trim().min(3, 'Say why the plan changed').max(300),
   });
type PlanValues = z.infer<ReturnType<typeof planSchema>>;

/** HR changes how an active loan or advance is repaid. Interest stays as agreed. */
function PlanDialog({
   loan,
   earliestStart,
   onClose,
}: {
   loan: AdminLoan;
   earliestStart: string;
   onClose: () => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const left = Math.max(1, loan.installments - loan.installmentsPaid);
   const form = useForm<PlanValues>({
      resolver: zodResolver(planSchema(earliestStart)),
      mode: 'onChange',
      defaultValues: { months: String(left), next: '', note: '' },
   });
   const reschedule = useMutation(
      trpc.loan.reschedule.mutationOptions({
         onSuccess: (r) => {
            toast.success(
               `Plan changed: ${taka(r.installmentAmount)} a month${r.startMonth ? ` from ${monthName(r.startMonth)}` : ''}`,
            );
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const months = Number(form.watch('months'));
   const next = form.watch('next');
   const monthsOk = Number.isInteger(months) && months >= 1 && months <= 60;
   const perMonth = monthsOk ? Math.ceil(loan.outstanding / months) : 0;
   const nextOk = !next || next >= earliestStart;
   const noun = loan.kind === 'advance' ? 'advance' : 'loan';
   return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>
                  Change {loan.name}’s {noun} plan
               </DialogTitle>
               <DialogDescription>
                  {taka(loan.outstanding)} is left to repay. Currently {taka(loan.installmentAmount)} a month
                  {loan.startMonth ? ` from ${monthName(loan.startMonth)}` : ''}. Any interest stays as
                  agreed.
               </DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  id='plan-form'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit((v) =>
                     reschedule.mutate({
                        loanId: loan.id,
                        remainingInstallments: Number(v.months),
                        nextMonth: v.next || undefined,
                        note: v.note,
                     }),
                  )}
               >
                  <div className='grid grid-cols-2 gap-4'>
                     <FormField
                        control={form.control}
                        name='months'
                        render={({ field }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel htmlFor='plan-months' className={FIELD_LABEL}>
                                 Remaining months
                              </FormLabel>
                              <FormControl>
                                 <Input {...field} id='plan-months' type='number' min={1} max={60} />
                              </FormControl>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='next'
                        render={({ field, fieldState }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel htmlFor='plan-next' className={FIELD_LABEL}>
                                 Next deduction from
                              </FormLabel>
                              <MonthPicker
                                 id='plan-next'
                                 min={earliestStart}
                                 value={field.value}
                                 invalid={!!fieldState.error}
                                 clearable
                                 placeholder='Keep current schedule'
                                 onChange={field.onChange}
                                 onBlur={field.onBlur}
                              />
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                  </div>
                  <p className='-mt-2 text-xs text-muted-foreground'>
                     Leave “Next deduction from” empty to keep the current schedule, or pick a later month for
                     a payment holiday (earliest {monthName(earliestStart)}).
                  </p>
                  {monthsOk && (
                     <p className='rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground'>
                        {taka(perMonth)} a month for {months} month{months === 1 ? '' : 's'}
                        {next && nextOk ? `, from ${monthName(next)}` : ''}
                     </p>
                  )}
                  <FormField
                     control={form.control}
                     name='note'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='plan-note' className={FIELD_LABEL}>
                              Why is the plan changing?
                           </FormLabel>
                           <FormControl>
                              <Input
                                 {...field}
                                 id='plan-note'
                                 placeholder='e.g. Smaller instalments after a family emergency'
                              />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <DialogFooter>
               <Button variant='outline' onClick={onClose}>
                  Back
               </Button>
               <Button
                  type='submit'
                  form='plan-form'
                  disabled={reschedule.isPending || !form.formState.isValid}
               >
                  {reschedule.isPending && <Loader2 className='animate-spin' />}
                  Change plan
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

function HistoryDialog({ loan, onClose }: { loan: AdminLoan; onClose: () => void }) {
   const trpc = useTRPC();
   const rows = useQuery(trpc.loan.repayments.queryOptions({ loanId: loan.id }));
   return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>{loan.name}’s repayments</DialogTitle>
               <DialogDescription>
                  {taka(loan.amount)} {loan.kind === 'advance' ? 'salary advance' : 'loan'}
                  {loan.startMonth && `, repaid from ${monthName(loan.startMonth)}`}.
               </DialogDescription>
            </DialogHeader>
            <PlanChanged loan={loan} />
            <Progress paid={loan.paid} total={loan.total} />
            {rows.data ? <RepaymentList rows={rows.data} /> : <Skeleton className='h-24' />}
         </DialogContent>
      </Dialog>
   );
}

const FILTERS: { value: string; label: string }[] = [
   { value: 'all', label: 'Any status' },
   { value: 'pending', label: 'Pending' },
   { value: 'active', label: 'Repaying' },
   { value: 'repaid', label: 'Repaid' },
   { value: 'rejected', label: 'Rejected' },
   { value: 'cancelled', label: 'Cancelled' },
];

const KINDS: { value: string; label: string }[] = [
   { value: 'all', label: 'Loans & advances' },
   { value: 'loan', label: 'Loans only' },
   { value: 'advance', label: 'Advances only' },
];

export function LoansAdmin() {
   const trpc = useTRPC();
   const [filter, setFilter] = useState('all');
   const [kind, setKind] = useState('all');
   const list = useQuery(
      trpc.loan.list.queryOptions({ status: filter === 'all' ? undefined : (filter as Status) }),
   );
   const [action, setAction] = useState<
      | { kind: 'approved' | 'rejected'; loan: AdminLoan }
      | { kind: 'repay'; loan: AdminLoan }
      | { kind: 'history'; loan: AdminLoan }
      | { kind: 'plan'; loan: AdminLoan }
      | null
   >(null);
   const loans = (list.data?.loans ?? []).filter((l) => kind === 'all' || l.kind === kind);
   const repaying = loans.filter((l) => l.status === 'active').length;
   const outstanding = loans.filter((l) => l.status === 'active').reduce((n, l) => n + l.outstanding, 0);

   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <p className='text-sm text-muted-foreground'>
               {list.data && (
                  <>
                     <HandCoins className='mr-1 inline size-4' />
                     {repaying} being repaid · {taka(outstanding)} outstanding
                     {(filter !== 'all' || kind !== 'all') && ' (in this view)'}
                  </>
               )}
            </p>
            <span className='flex flex-wrap gap-2'>
               <Select value={kind} items={KINDS} onValueChange={(v) => setKind(String(v))}>
                  <SelectTrigger className='h-10 w-44 rounded-full bg-card'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     {KINDS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                           {f.label}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
               <Select value={filter} items={FILTERS} onValueChange={(v) => setFilter(String(v))}>
                  <SelectTrigger className='h-10 w-44 rounded-full bg-card'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     {FILTERS.map((f) => (
                        <SelectItem key={f.value} value={f.value}>
                           {f.label}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </span>
         </div>

         {list.data && loans.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>Nothing here</EmptyTitle>
                  <EmptyDescription>
                     Loan and advance requests from employees show up here for approval.
                  </EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <Card
               className={cn(
                  'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
                  list.isFetching && 'opacity-70',
               )}
            >
               <Table>
                  <TableHeader className='bg-muted/60'>
                     <TableRow className='hover:bg-transparent'>
                        {['Employee', 'Loan', 'Monthly', 'Status', 'Repaid', 'Starts', ''].map((h) => (
                           <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                              {h}
                           </TableHead>
                        ))}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                     {!list.data &&
                        Array.from({ length: 4 }, (_, i) => (
                           <TableRow key={i}>
                              <TableCell colSpan={7}>
                                 <Skeleton className='h-6' />
                              </TableCell>
                           </TableRow>
                        ))}
                     {loans.map((l) => (
                        <TableRow key={l.id}>
                           <TableCell className='py-2.5'>
                              <span className='block font-semibold'>{l.name}</span>
                              <span className='block text-xs text-muted-foreground'>
                                 {l.code} · {l.designation}
                              </span>
                           </TableCell>
                           <TableCell className='text-sm'>
                              <span className='flex items-center gap-2'>
                                 <span className='font-semibold tabular-nums'>{taka(l.amount)}</span>
                                 <Badge
                                    className={cn(
                                       'rounded-full border-0 text-[11px]',
                                       l.kind === 'advance'
                                          ? 'bg-brand-accent/12 text-brand-accent'
                                          : 'bg-muted text-muted-foreground',
                                    )}
                                 >
                                    {l.kind === 'advance' ? `Advance · ${l.percent ?? ''}%` : 'Loan'}
                                 </Badge>
                              </span>
                              <span
                                 className='block max-w-48 truncate text-xs text-muted-foreground'
                                 title={l.reason}
                              >
                                 {l.kind !== 'advance' && l.gross
                                    ? `${(l.amount / l.gross).toFixed(1)}× gross · `
                                    : ''}
                                 {l.reason}
                              </span>
                              <InterestLine loan={l} />
                           </TableCell>
                           <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                              {l.kind === 'advance' ? (
                                 <span className='text-muted-foreground'>one-off</span>
                              ) : (
                                 <>
                                    {`${taka(l.installmentAmount)} × ${l.installments}`}
                                    {instalmentText(l) && (
                                       <span className='block text-xs text-muted-foreground'>
                                          {instalmentText(l)}
                                       </span>
                                    )}
                                 </>
                              )}
                           </TableCell>
                           <TableCell>
                              <StatusBadge status={l.status} />
                              {l.decidedBy && l.status !== 'pending' && l.status !== 'cancelled' && (
                                 <span className='mt-0.5 block text-xs text-muted-foreground'>
                                    by {l.decidedBy}
                                 </span>
                              )}
                              {l.rescheduledAt && (
                                 <span
                                    className='mt-0.5 block text-xs text-muted-foreground'
                                    title={l.rescheduleNote ?? undefined}
                                 >
                                    Plan changed {formatDate(l.rescheduledAt)}
                                 </span>
                              )}
                           </TableCell>
                           <TableCell className='min-w-44'>
                              {l.status === 'active' || l.status === 'repaid' ? (
                                 <Progress paid={l.paid} total={l.total} />
                              ) : (
                                 <span className='text-sm text-muted-foreground'>—</span>
                              )}
                           </TableCell>
                           <TableCell className='text-sm whitespace-nowrap'>
                              {l.startMonth ? monthName(l.startMonth) : '—'}
                           </TableCell>
                           <TableCell className='text-right whitespace-nowrap'>
                              <span className='inline-flex gap-1.5'>
                                 {l.status === 'pending' && (
                                    <>
                                       <Button
                                          size='sm'
                                          className='rounded-full'
                                          onClick={() => setAction({ kind: 'approved', loan: l })}
                                       >
                                          <Check />
                                          Approve
                                       </Button>
                                       <Button
                                          size='sm'
                                          variant='outline'
                                          className='rounded-full'
                                          onClick={() => setAction({ kind: 'rejected', loan: l })}
                                       >
                                          <X />
                                          Reject
                                       </Button>
                                    </>
                                 )}
                                 {l.status === 'active' && (
                                    <DropdownMenu>
                                       <DropdownMenuTrigger
                                          render={
                                             <Button size='sm' variant='outline' className='rounded-full' />
                                          }
                                       >
                                          <MoreHorizontal />
                                          Manage
                                       </DropdownMenuTrigger>
                                       <DropdownMenuContent align='end' className='min-w-48'>
                                          <DropdownMenuItem
                                             onClick={() => setAction({ kind: 'repay', loan: l })}
                                          >
                                             <Wallet className='size-4' />
                                             Record repayment
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                             onClick={() => setAction({ kind: 'plan', loan: l })}
                                          >
                                             <CalendarClock className='size-4' />
                                             Change plan
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                             onClick={() => setAction({ kind: 'history', loan: l })}
                                          >
                                             <History className='size-4' />
                                             History
                                          </DropdownMenuItem>
                                       </DropdownMenuContent>
                                    </DropdownMenu>
                                 )}
                                 {l.status === 'repaid' && (
                                    <Button
                                       size='sm'
                                       variant='ghost'
                                       className='rounded-full'
                                       onClick={() => setAction({ kind: 'history', loan: l })}
                                    >
                                       <History />
                                       History
                                    </Button>
                                 )}
                              </span>
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </Card>
         )}

         {action && (action.kind === 'approved' || action.kind === 'rejected') && list.data && (
            <DecideDialog
               key={`${action.loan.id}-${action.kind}`}
               loan={action.loan}
               decision={action.kind}
               earliestStart={list.data.earliestStart}
               onClose={() => setAction(null)}
            />
         )}
         {action?.kind === 'repay' && (
            <RepayDialog key={action.loan.id} loan={action.loan} onClose={() => setAction(null)} />
         )}
         {action?.kind === 'plan' && list.data && (
            <PlanDialog
               key={action.loan.id}
               loan={action.loan}
               earliestStart={list.data.earliestStart}
               onClose={() => setAction(null)}
            />
         )}
         {action?.kind === 'history' && (
            <HistoryDialog key={action.loan.id} loan={action.loan} onClose={() => setAction(null)} />
         )}
      </div>
   );
}
