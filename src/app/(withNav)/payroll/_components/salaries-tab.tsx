'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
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
import { DatePicker } from '@/components/ui/date-picker';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetFooter,
   SheetHeader,
   SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addDays, dateLabel, monthRange } from '@/lib/calendar';
import { taka } from '@/lib/money';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Person = RouterOutputs['payroll']['salaries'][number];
type HistoryRow = RouterOutputs['payroll']['salaryHistory'][number];

const FIELDS = [
   ['basic', 'Basic'],
   ['houseRent', 'House rent'],
   ['medical', 'Medical'],
   ['conveyance', 'Conveyance'],
   ['otherAllowance', 'Other allowance'],
] as const;

const grossOf = (h: Pick<HistoryRow, 'basic' | 'houseRent' | 'medical' | 'conveyance' | 'otherAllowance'>) =>
   h.basic + h.houseRent + h.medical + h.conveyance + h.otherAllowance;

/** Plain-label look for form labels (FormLabel defaults to a small muted style). */
const FIELD_LABEL = 'text-sm leading-none font-medium text-foreground data-[error=true]:text-destructive';

/** Whole taka from a text input ('' counts as 0). */
const money = z.string().trim().regex(/^\d*$/, 'Whole taka only');
const toTaka = (v: string) => Number(v || 0);

/** Mirrors `payroll.saveSalary` on the server. */
const salarySchema = z
   .object({
      effectiveFrom: z.string().min(1, 'Pick the date it starts'),
      basic: money.refine((v) => toTaka(v) > 0, 'Enter the basic salary'),
      houseRent: money,
      medical: money,
      conveyance: money,
      otherAllowance: money,
      monthlyTax: money,
      note: z.string().trim().max(200),
   })
   .refine((v) => toTaka(v.monthlyTax) <= FIELDS.reduce((n, [k]) => n + toTaka(v[k]), 0), {
      path: ['monthlyTax'],
      message: 'Monthly tax can’t be more than the gross salary.',
   });
type SalaryValues = z.infer<typeof salarySchema>;

function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () => queryClient.invalidateQueries({ queryKey: trpc.payroll.pathKey() });
}

/** Set a salary from a date (a change keeps the old one in the history). */
function SalarySheet({ person, today, onClose }: { person: Person; today: string; onClose: () => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const history = useQuery(trpc.payroll.salaryHistory.queryOptions({ employeeId: person.id }));
   const nextMonthStart = addDays(monthRange(today.slice(0, 7)).end, 1);
   const s = person.salary;
   const form = useForm<SalaryValues>({
      resolver: zodResolver(salarySchema),
      mode: 'onChange',
      defaultValues: {
         // A change usually starts next month; a first salary starts when they joined.
         effectiveFrom: s ? nextMonthStart : person.joiningDate,
         basic: s ? String(s.basic) : '',
         houseRent: s ? String(s.houseRent) : '',
         medical: s ? String(s.medical) : '',
         conveyance: s ? String(s.conveyance) : '',
         otherAllowance: s ? String(s.otherAllowance) : '',
         monthlyTax: s ? String(s.monthlyTax) : '',
         note: '',
      },
   });
   const [removing, setRemoving] = useState<HistoryRow | null>(null);
   const watched = form.watch();
   const gross = FIELDS.reduce((n, [k]) => n + (Number(watched[k]) || 0), 0);

   const save = useMutation(
      trpc.payroll.saveSalary.mutationOptions({
         onSuccess: () => {
            toast.success(`Salary saved for ${person.name}`);
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const remove = useMutation(
      trpc.payroll.removeSalary.mutationOptions({
         onSuccess: () => {
            toast.success('Salary removed from the history');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   return (
      <Sheet open onOpenChange={(o) => !o && onClose()}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>{person.name}</SheetTitle>
               <SheetDescription>
                  {person.code} · {person.designation} · monthly amounts in BDT
               </SheetDescription>
            </SheetHeader>
            <Form {...form}>
               <form
                  id='salary-form'
                  className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
                  onSubmit={form.handleSubmit((v) =>
                     save.mutate({
                        employeeId: person.id,
                        effectiveFrom: v.effectiveFrom,
                        basic: toTaka(v.basic),
                        houseRent: toTaka(v.houseRent),
                        medical: toTaka(v.medical),
                        conveyance: toTaka(v.conveyance),
                        otherAllowance: toTaka(v.otherAllowance),
                        monthlyTax: toTaka(v.monthlyTax),
                        note: v.note || undefined,
                     }),
                  )}
               >
                  <FormField
                     control={form.control}
                     name='effectiveFrom'
                     render={({ field, fieldState }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='sal-from' className={FIELD_LABEL}>
                              Starts from
                           </FormLabel>
                           <DatePicker
                              id='sal-from'
                              value={field.value}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              invalid={!!fieldState.error}
                           />
                           <p className='text-xs text-muted-foreground'>
                              Payroll uses the salary in force at the end of each month.
                           </p>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />
                  <div className='grid grid-cols-2 gap-4'>
                     {[...FIELDS, ['monthlyTax', 'Monthly tax (TDS)'] as const].map(([k, l]) => (
                        <FormField
                           key={k}
                           control={form.control}
                           name={k}
                           render={({ field }) => (
                              <FormItem className='gap-1.5'>
                                 <FormLabel
                                    htmlFor={k === 'monthlyTax' ? 'sal-tax' : `sal-${k}`}
                                    className={FIELD_LABEL}
                                 >
                                    {l}
                                 </FormLabel>
                                 <FormControl>
                                    <Input
                                       {...field}
                                       id={k === 'monthlyTax' ? 'sal-tax' : `sal-${k}`}
                                       type='number'
                                       min={0}
                                       inputMode='numeric'
                                    />
                                 </FormControl>
                                 <FormMessage className='text-xs' />
                              </FormItem>
                           )}
                        />
                     ))}
                  </div>
                  <div className='flex items-center justify-between rounded-xl bg-accent px-4 py-3 text-accent-foreground'>
                     <span className='text-sm font-medium'>Gross per month</span>
                     <span className='text-lg font-extrabold tabular-nums'>{taka(gross)}</span>
                  </div>
                  <FormField
                     control={form.control}
                     name='note'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel htmlFor='sal-note' className={FIELD_LABEL}>
                              Note (optional)
                           </FormLabel>
                           <FormControl>
                              <Input
                                 {...field}
                                 id='sal-note'
                                 maxLength={200}
                                 placeholder='e.g. Annual increment, promotion'
                              />
                           </FormControl>
                           <FormMessage className='text-xs' />
                        </FormItem>
                     )}
                  />

                  <div className='flex flex-col gap-2'>
                     <p className='text-sm font-semibold'>History</p>
                     {!history.data && <Skeleton className='h-16 rounded-xl' />}
                     {history.data?.length === 0 && (
                        <p className='text-sm text-muted-foreground'>No salary set yet.</p>
                     )}
                     <ul className='flex flex-col divide-y rounded-xl border'>
                        {history.data?.map((h) => (
                           <li
                              key={h.id}
                              className='flex items-center justify-between gap-3 px-3 py-2 text-sm'
                           >
                              <span>
                                 <span className='block font-medium'>From {dateLabel(h.effectiveFrom)}</span>
                                 <span className='block text-xs text-muted-foreground'>
                                    {h.monthlyTax > 0 ? `Tax ${taka(h.monthlyTax)}` : 'No tax'}
                                    {h.note && ` · ${h.note}`}
                                 </span>
                              </span>
                              <span className='flex items-center gap-1'>
                                 <span className='font-semibold tabular-nums'>{taka(grossOf(h))}</span>
                                 <Button
                                    type='button'
                                    variant='ghost'
                                    size='icon-sm'
                                    className='rounded-full text-destructive'
                                    aria-label={`Remove the salary from ${dateLabel(h.effectiveFrom)}`}
                                    onClick={() => setRemoving(h)}
                                 >
                                    <Trash2 />
                                 </Button>
                              </span>
                           </li>
                        ))}
                     </ul>
                  </div>
               </form>
            </Form>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={onClose}>
                  Cancel
               </Button>
               <Button type='submit' form='salary-form' disabled={!form.formState.isValid || save.isPending}>
                  {save.isPending && <Loader2 className='animate-spin' />}
                  Save salary
               </Button>
            </SheetFooter>
         </SheetContent>
         <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>Remove this salary?</AlertDialogTitle>
                  <AlertDialogDescription>
                     {removing &&
                        `The salary from ${dateLabel(removing.effectiveFrom)} (${taka(grossOf(removing))}) is deleted from the history. Salaries a finalized payroll used can’t be removed.`}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction
                     variant='destructive'
                     onClick={() => {
                        if (removing) remove.mutate({ id: removing.id });
                        setRemoving(null);
                     }}
                  >
                     Remove
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </Sheet>
   );
}

/** HR: everyone's current salary; set up or change one. */
export function SalariesTab({ today }: { today: string }) {
   const trpc = useTRPC();
   const { data } = useQuery(trpc.payroll.salaries.queryOptions());
   const [filter, setFilter] = useState('');
   const [onlyMissing, setOnlyMissing] = useState(false);
   const [editing, setEditing] = useState<Person | null>(null);
   const missing = (data ?? []).filter((p) => !p.salary).length;
   const q = filter.trim().toLowerCase();
   const rows = (data ?? []).filter(
      (p) =>
         (!onlyMissing || !p.salary) &&
         (!q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)),
   );

   return (
      <div className='flex flex-col gap-4'>
         {missing > 0 && (
            <p className='rounded-2xl bg-highlight/14 px-4 py-3 text-sm'>
               <span className='font-semibold'>
                  {missing} {missing === 1 ? 'person has' : 'people have'} no salary yet;
               </span>{' '}
               payroll skips them until one is set.
            </p>
         )}
         <div className='flex flex-wrap items-center gap-4'>
            <div className='relative w-full max-w-xs'>
               <Search className='pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground' />
               <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder='Filter by name or ID'
                  aria-label='Filter employees'
                  className='h-10 rounded-full bg-card pl-10'
               />
            </div>
            <div className='flex items-center gap-2 text-sm'>
               <Switch id='only-missing' checked={onlyMissing} onCheckedChange={setOnlyMissing} />
               <Label htmlFor='only-missing'>Only people without a salary</Label>
            </div>
         </div>
         <Card className='gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border'>
            <Table>
               <TableHeader className='bg-muted/60'>
                  <TableRow className='hover:bg-transparent'>
                     {['Employee', 'Department', 'Gross', 'Basic', 'Tax (TDS)', 'Since', ''].map((h) => (
                        <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                           {h}
                        </TableHead>
                     ))}
                  </TableRow>
               </TableHeader>
               <TableBody>
                  {!data &&
                     Array.from({ length: 8 }, (_, i) => (
                        <TableRow key={i}>
                           <TableCell colSpan={7}>
                              <Skeleton className='h-6' />
                           </TableCell>
                        </TableRow>
                     ))}
                  {data && rows.length === 0 && (
                     <TableRow>
                        <TableCell colSpan={7} className='py-8 text-center text-sm text-muted-foreground'>
                           No one matches.
                        </TableCell>
                     </TableRow>
                  )}
                  {rows.map((p) => (
                     <TableRow key={p.id} className={cn(!p.salary && 'bg-highlight/8')}>
                        <TableCell className='py-2.5'>
                           <span className='block font-semibold'>{p.name}</span>
                           <span className='block text-xs text-muted-foreground'>
                              {p.code} · {p.designation}
                           </span>
                        </TableCell>
                        <TableCell className='text-sm'>{label(DEPARTMENTS, p.department)}</TableCell>
                        <TableCell className='text-sm font-semibold whitespace-nowrap tabular-nums'>
                           {p.gross !== null ? (
                              taka(p.gross)
                           ) : (
                              <Badge className='rounded-full border-0 bg-highlight/18 text-warning'>
                                 Not set
                              </Badge>
                           )}
                        </TableCell>
                        <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                           {p.salary ? taka(p.salary.basic) : '—'}
                        </TableCell>
                        <TableCell className='text-sm whitespace-nowrap tabular-nums'>
                           {p.salary ? (p.salary.monthlyTax ? taka(p.salary.monthlyTax) : 'None') : '—'}
                        </TableCell>
                        <TableCell className='text-sm whitespace-nowrap'>
                           {p.salary ? dateLabel(p.salary.effectiveFrom) : '—'}
                        </TableCell>
                        <TableCell className='text-right'>
                           <Button
                              variant={p.salary ? 'ghost' : 'default'}
                              size='sm'
                              className='rounded-full'
                              onClick={() => setEditing(p)}
                           >
                              {p.salary ? <Pencil /> : <Plus />}
                              {p.salary ? 'Change' : 'Set up'}
                           </Button>
                        </TableCell>
                     </TableRow>
                  ))}
               </TableBody>
            </Table>
         </Card>
         {editing && (
            <SalarySheet key={editing.id} person={editing} today={today} onClose={() => setEditing(null)} />
         )}
      </div>
   );
}
