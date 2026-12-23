'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
   FileDown,
   FileText,
   Loader2,
   Lock,
   Pencil,
   RefreshCw,
   Search,
   Trash2,
   TriangleAlert,
} from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { MonthPicker } from '@/components/ui/date-picker';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useUrlState } from '@/hooks/use-url-state';
import { addDays } from '@/lib/calendar';
import { formatDate } from '@/lib/format';
import { monthName, taka } from '@/lib/money';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Slip = RouterOutputs['payroll']['run']['slips'][number];
type Missing = { id: number; name: string; code: string };

const fmtDays = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () => queryClient.invalidateQueries({ queryKey: trpc.payroll.pathKey() });
}

function StatusBadge({ status }: { status: 'draft' | 'finalized' }) {
   return (
      <Badge
         className={cn(
            'rounded-full border-0',
            status === 'finalized' ? 'bg-success/12 text-success' : 'bg-highlight/18 text-warning',
         )}
      >
         {status === 'finalized' ? 'Finalized' : 'Draft'}
      </Badge>
   );
}

function Tiles({ items }: { items: { label: string; value: string; tone?: string }[] }) {
   return (
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
         {items.map((i) => (
            <Card key={i.label} className='gap-0 rounded-2xl px-4 py-3 shadow-soft ring-border'>
               <p className={cn('text-2xl font-extrabold tabular-nums', i.tone)}>{i.value}</p>
               <p className='text-xs text-muted-foreground'>{i.label}</p>
            </Card>
         ))}
      </div>
   );
}

/** Plain-label look for form labels (FormLabel defaults to a small muted style). */
const FIELD_LABEL = 'text-sm leading-none font-medium text-foreground data-[error=true]:text-destructive';

const money = z.string().trim().regex(/^\d*$/, 'Whole taka only');

/** Mirrors `payroll.adjust`: whole taka, and a note whenever there's a bonus or deduction. */
const adjustSchema = z
   .object({ bonus: money, otherDeduction: money, note: z.string().trim().max(200) })
   .refine((v) => !(Number(v.bonus || 0) > 0 || Number(v.otherDeduction || 0) > 0) || v.note.length > 0, {
      path: ['note'],
      message: 'Add a note to explain it.',
   });
type AdjustValues = z.infer<typeof adjustSchema>;

/** Bonus / extra deduction on a draft payslip; a note is required so the payslip explains it. */
function AdjustDialog({ slip, onClose }: { slip: Slip | null; onClose: () => void }) {
   return (
      <Dialog open={slip !== null} onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>Adjust {slip?.name}’s pay</DialogTitle>
               <DialogDescription>
                  A one-off bonus or deduction for this month only. It shows on their payslip with your note.
               </DialogDescription>
            </DialogHeader>
            {/* Keyed by slip: each payslip opens with its own saved values. */}
            {slip && <AdjustForm key={slip.id} slip={slip} onClose={onClose} />}
         </DialogContent>
      </Dialog>
   );
}

function AdjustForm({ slip, onClose }: { slip: Slip; onClose: () => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const form = useForm<AdjustValues>({
      resolver: zodResolver(adjustSchema),
      mode: 'onChange',
      defaultValues: {
         bonus: slip.bonus ? String(slip.bonus) : '',
         otherDeduction: slip.otherDeduction ? String(slip.otherDeduction) : '',
         note: slip.adjustmentNote ?? '',
      },
   });
   const save = useMutation(
      trpc.payroll.adjust.mutationOptions({
         onSuccess: () => {
            toast.success('Payslip adjusted');
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Form {...form}>
         <form
            id='adjust-form'
            className='flex flex-col gap-4'
            onSubmit={form.handleSubmit((v) =>
               save.mutate({
                  slipId: slip.id,
                  bonus: Number(v.bonus || 0),
                  otherDeduction: Number(v.otherDeduction || 0),
                  note: v.note || undefined,
               }),
            )}
         >
            <div className='grid grid-cols-2 gap-4'>
               <FormField
                  control={form.control}
                  name='bonus'
                  render={({ field }) => (
                     <FormItem className='gap-1.5'>
                        <FormLabel htmlFor='adj-bonus' className={FIELD_LABEL}>
                           Bonus (BDT)
                        </FormLabel>
                        <FormControl>
                           <Input {...field} id='adj-bonus' type='number' min={0} inputMode='numeric' />
                        </FormControl>
                        <FormMessage className='text-xs' />
                     </FormItem>
                  )}
               />
               <FormField
                  control={form.control}
                  name='otherDeduction'
                  render={({ field }) => (
                     <FormItem className='gap-1.5'>
                        <FormLabel htmlFor='adj-other' className={FIELD_LABEL}>
                           Other deduction (BDT)
                        </FormLabel>
                        <FormControl>
                           <Input {...field} id='adj-other' type='number' min={0} inputMode='numeric' />
                        </FormControl>
                        <FormMessage className='text-xs' />
                     </FormItem>
                  )}
               />
            </div>
            <FormField
               control={form.control}
               name='note'
               render={({ field }) => (
                  <FormItem className='gap-1.5'>
                     <FormLabel htmlFor='adj-note' className={FIELD_LABEL}>
                        Note
                     </FormLabel>
                     <FormControl>
                        <Textarea
                           {...field}
                           id='adj-note'
                           rows={2}
                           maxLength={200}
                           placeholder='e.g. Festival bonus, or salary advance repayment'
                        />
                     </FormControl>
                     <FormMessage className='text-xs' />
                  </FormItem>
               )}
            />
         </form>
         <DialogFooter>
            <Button variant='outline' className='rounded-full' onClick={onClose}>
               Cancel
            </Button>
            <Button
               type='submit'
               form='adjust-form'
               className='rounded-full'
               disabled={!form.formState.isValid || save.isPending}
            >
               {save.isPending && <Loader2 className='animate-spin' />}
               Save
            </Button>
         </DialogFooter>
      </Form>
   );
}

function DeductionsCell({ slip }: { slip: Slip }) {
   const lines = [
      ...slip.deductions,
      ...(slip.otherDeduction
         ? [
              {
                 label: 'Other deduction',
                 amount: slip.otherDeduction,
                 detail: slip.adjustmentNote ?? undefined,
              },
           ]
         : []),
   ];
   if (!lines.length) return <span className='text-muted-foreground'>—</span>;
   return (
      <Popover>
         <PopoverTrigger
            render={
               <button
                  type='button'
                  aria-label={`Deductions for ${slip.name}: ${taka(slip.totalDeductions)}`}
                  className='text-destructive tabular-nums underline decoration-dotted underline-offset-4'
               />
            }
         >
            − {taka(slip.totalDeductions)}
         </PopoverTrigger>
         <PopoverContent align='start' className='w-72 gap-2 p-3 text-sm'>
            <p className='font-semibold'>Deductions</p>
            <ul className='flex flex-col gap-1.5'>
               {lines.map((l) => (
                  <li key={l.label} className='flex justify-between gap-3'>
                     <span>
                        {l.label}
                        {l.detail && <span className='block text-xs text-muted-foreground'>{l.detail}</span>}
                     </span>
                     <span className='tabular-nums'>{taka(l.amount)}</span>
                  </li>
               ))}
            </ul>
         </PopoverContent>
      </Popover>
   );
}

function MissingBox({ missing }: { missing: Missing[] }) {
   if (!missing.length) return null;
   return (
      <div className='flex gap-3 rounded-2xl bg-highlight/14 px-4 py-3 text-sm'>
         <TriangleAlert className='mt-0.5 size-4 shrink-0 text-warning' />
         <div>
            <p className='font-semibold'>
               {missing.length} {missing.length === 1 ? 'person was' : 'people were'} skipped: no salary set
            </p>
            <p className='text-muted-foreground'>
               {missing.map((m) => `${m.name} (${m.code})`).join(', ')}. Set their salary in the Salaries tab,
               then recalculate.
            </p>
         </div>
      </div>
   );
}

/** HR: one month's payroll: generate, review, adjust, finalize, export. */
export function RunTab({ today }: { today: string }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [params, setParams] = useUrlState();
   const thisMonth = today.slice(0, 7);
   const lastMonth = addDays(`${thisMonth}-01`, -1).slice(0, 7);
   const month = params.get('month') ?? lastMonth;
   const [filter, setFilter] = useState('');
   const [adjusting, setAdjusting] = useState<Slip | null>(null);
   const [confirm, setConfirm] = useState<'finalize' | 'discard' | null>(null);
   const [missing, setMissing] = useState<{ month: string; list: Missing[] } | null>(null);

   const runs = useQuery(trpc.payroll.runs.queryOptions());
   const data = useQuery(trpc.payroll.run.queryOptions({ month }, { placeholderData: keepPreviousData }));
   const generate = useMutation(
      trpc.payroll.generate.mutationOptions({
         onSuccess: (r) => {
            toast.success(`Payroll calculated for ${r.slips} ${r.slips === 1 ? 'person' : 'people'}`);
            setMissing({ month, list: r.missing });
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const finalize = useMutation(
      trpc.payroll.finalize.mutationOptions({
         onSuccess: (r) => {
            toast.success(`Payroll finalized. ${r.employees} payslips are ready.`);
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const discard = useMutation(
      trpc.payroll.discard.mutationOptions({
         onSuccess: () => {
            toast.success('Draft discarded');
            setMissing(null);
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   const run = data.data?.run ?? null;
   const slips = data.data?.slips ?? [];
   const q = filter.trim().toLowerCase();
   const shown = q
      ? slips.filter((s) => s.name.toLowerCase().includes(q) || s.employeeCode.toLowerCase().includes(q))
      : slips;
   const total = (f: (s: Slip) => number) => slips.reduce((n, s) => n + f(s), 0);
   const busy = generate.isPending || finalize.isPending || discard.isPending;
   const draft = run?.status === 'draft';

   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center gap-3'>
            <MonthPicker
               value={month}
               max={thisMonth}
               onChange={(v) => v && setParams({ month: v })}
               className='h-10 w-48 rounded-full'
               aria-label='Payroll month'
            />
            <div className='flex flex-wrap gap-2'>
               {runs.data?.slice(0, 6).map((r) => (
                  <button
                     key={r.id}
                     type='button'
                     onClick={() => setParams({ month: r.month })}
                     className={cn(
                        'flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted',
                        r.month === month && 'border-primary ring-1 ring-primary',
                     )}
                  >
                     <span className='font-semibold'>{monthName(r.month)}</span>
                     <span className='text-muted-foreground tabular-nums'>{taka(r.net)}</span>
                     <StatusBadge status={r.status} />
                  </button>
               ))}
            </div>
         </div>

         {data.data && !run ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No payroll for {monthName(month)} yet</EmptyTitle>
                  <EmptyDescription>
                     Generate a draft from salaries, unpaid leave and attendance. You can review and adjust it
                     before finalizing.
                  </EmptyDescription>
               </EmptyHeader>
               <EmptyContent>
                  <Button className='rounded-full' disabled={busy} onClick={() => generate.mutate({ month })}>
                     {generate.isPending ? <Loader2 className='animate-spin' /> : <RefreshCw />}
                     Generate payroll
                  </Button>
               </EmptyContent>
            </Empty>
         ) : !data.data ? (
            <Skeleton className='h-96 rounded-2xl' />
         ) : (
            <>
               <div className='flex flex-wrap items-center justify-between gap-3'>
                  <div className='flex items-center gap-3'>
                     <h2 className='text-lg font-bold'>{monthName(month)}</h2>
                     {run && <StatusBadge status={run.status} />}
                     {run?.finalizedAt && (
                        <span className='text-sm text-muted-foreground'>
                           on {formatDate(run.finalizedAt)}
                        </span>
                     )}
                  </div>
                  <div className='flex flex-wrap gap-2'>
                     {draft && (
                        <>
                           <Button
                              variant='ghost'
                              className='rounded-full text-destructive'
                              disabled={busy}
                              onClick={() => setConfirm('discard')}
                           >
                              <Trash2 />
                              Discard draft
                           </Button>
                           <Button
                              variant='outline'
                              className='rounded-full'
                              disabled={busy}
                              onClick={() => generate.mutate({ month })}
                           >
                              {generate.isPending ? <Loader2 className='animate-spin' /> : <RefreshCw />}
                              Recalculate
                           </Button>
                        </>
                     )}
                     <Button
                        variant='outline'
                        className='rounded-full'
                        render={
                           <a
                              href={`/api/export/payroll?month=${month}`}
                              download
                              aria-label='Download Excel'
                           />
                        }
                        nativeButton={false}
                     >
                        <FileDown />
                        Download Excel
                     </Button>
                     {draft && (
                        <Button
                           className='rounded-full'
                           disabled={busy || !data.data.canFinalize}
                           title={data.data.canFinalize ? undefined : 'You can finalize after the month ends'}
                           onClick={() => setConfirm('finalize')}
                        >
                           <Lock />
                           Finalize
                        </Button>
                     )}
                  </div>
               </div>
               {draft && !data.data.canFinalize && (
                  <p className='-mt-2 text-sm text-muted-foreground'>
                     This month isn’t over yet: the numbers are month to date. You can finalize after the
                     month ends.
                  </p>
               )}
               {missing?.month === month && <MissingBox missing={missing.list} />}

               <Tiles
                  items={[
                     { label: 'Employees', value: String(slips.length) },
                     { label: 'Gross pay', value: taka(total((s) => s.gross)) },
                     {
                        label: 'Deductions',
                        value: taka(total((s) => s.totalDeductions)),
                        tone: 'text-destructive',
                     },
                     { label: 'Net pay', value: taka(total((s) => s.net)), tone: 'text-success' },
                  ]}
               />

               <div className='relative max-w-xs'>
                  <Search className='pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground' />
                  <Input
                     value={filter}
                     onChange={(e) => setFilter(e.target.value)}
                     placeholder='Filter by name or ID'
                     aria-label='Filter payslips'
                     className='h-10 rounded-full bg-card pl-10'
                  />
               </div>

               <Card
                  className={cn(
                     'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
                     data.isFetching && 'opacity-70',
                  )}
               >
                  <Table>
                     <TableHeader className='bg-muted/60'>
                        <TableRow className='hover:bg-transparent'>
                           {[
                              'Employee',
                              'Department',
                              'Days',
                              'Gross',
                              'Deductions',
                              'Adjustments',
                              'Net',
                              '',
                           ].map((h) => (
                              <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                                 {h}
                              </TableHead>
                           ))}
                        </TableRow>
                     </TableHeader>
                     <TableBody>
                        {shown.length === 0 && (
                           <TableRow>
                              <TableCell
                                 colSpan={8}
                                 className='py-8 text-center text-sm text-muted-foreground'
                              >
                                 {slips.length
                                    ? 'No one matches that filter.'
                                    : 'No payslips in this payroll.'}
                              </TableCell>
                           </TableRow>
                        )}
                        {shown.map((s) => (
                           <TableRow key={s.id}>
                              <TableCell className='py-2.5'>
                                 <span className='block font-semibold'>{s.name}</span>
                                 <span className='block text-xs text-muted-foreground'>
                                    {s.employeeCode} · {s.designation}
                                 </span>
                              </TableCell>
                              <TableCell className='text-sm'>{label(DEPARTMENTS, s.department)}</TableCell>
                              <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                                 {s.presentDays}/{s.workingDays}
                                 {(s.unpaidLeaveDays > 0 || s.absentDays > 0 || s.lateCount > 0) && (
                                    <span className='block text-xs text-muted-foreground'>
                                       {[
                                          s.unpaidLeaveDays > 0 && `${fmtDays(s.unpaidLeaveDays)} unpaid`,
                                          s.absentDays > 0 && `${s.absentDays} absent`,
                                          s.lateCount > 0 && `${s.lateCount} late`,
                                       ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                    </span>
                                 )}
                              </TableCell>
                              <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                                 {taka(s.gross)}
                              </TableCell>
                              <TableCell className='text-sm whitespace-nowrap'>
                                 <DeductionsCell slip={s} />
                              </TableCell>
                              <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                                 {s.bonus > 0 && (
                                    <span className='block text-success'>+ {taka(s.bonus)}</span>
                                 )}
                                 {s.otherDeduction > 0 && (
                                    <span className='block text-destructive'>− {taka(s.otherDeduction)}</span>
                                 )}
                                 {!s.bonus && !s.otherDeduction && (
                                    <span className='text-muted-foreground'>—</span>
                                 )}
                              </TableCell>
                              <TableCell className='text-sm font-bold whitespace-nowrap tabular-nums'>
                                 {taka(s.net)}
                              </TableCell>
                              <TableCell className='text-right whitespace-nowrap'>
                                 {draft && (
                                    <Button
                                       variant='ghost'
                                       size='sm'
                                       className='rounded-full'
                                       onClick={() => setAdjusting(s)}
                                    >
                                       <Pencil />
                                       Adjust
                                    </Button>
                                 )}
                                 <Button
                                    variant='ghost'
                                    size='sm'
                                    className='rounded-full'
                                    render={
                                       <a
                                          href={`/api/payslips/${s.id}`}
                                          target='_blank'
                                          rel='noreferrer'
                                          aria-label={`Payslip PDF for ${s.name}`}
                                       />
                                    }
                                    nativeButton={false}
                                 >
                                    <FileText />
                                    PDF
                                 </Button>
                              </TableCell>
                           </TableRow>
                        ))}
                     </TableBody>
                  </Table>
               </Card>
            </>
         )}

         <AdjustDialog slip={adjusting} onClose={() => setAdjusting(null)} />
         <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>
                     {confirm === 'finalize'
                        ? `Finalize ${monthName(month)} payroll?`
                        : `Discard the ${monthName(month)} draft?`}
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                     {confirm === 'finalize'
                        ? `Payslips are locked and employees are notified. ${slips.length} people, net pay ${taka(total((s) => s.net))}. This can’t be undone.`
                        : 'The draft and any adjustments you made are deleted. You can generate it again later.'}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>Back</AlertDialogCancel>
                  <AlertDialogAction
                     variant={confirm === 'discard' ? 'destructive' : 'default'}
                     onClick={() => {
                        if (confirm === 'finalize') finalize.mutate({ month });
                        if (confirm === 'discard') discard.mutate({ month });
                        setConfirm(null);
                     }}
                  >
                     {confirm === 'finalize' ? 'Finalize payroll' : 'Discard draft'}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </div>
   );
}
