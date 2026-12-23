'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
type Amounts = Record<(typeof FIELDS)[number][0] | 'monthlyTax', string>;

const grossOf = (h: Pick<HistoryRow, 'basic' | 'houseRent' | 'medical' | 'conveyance' | 'otherAllowance'>) =>
   h.basic + h.houseRent + h.medical + h.conveyance + h.otherAllowance;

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
   // A change usually starts next month; a first salary starts when they joined.
   const [effectiveFrom, setEffectiveFrom] = useState(s ? nextMonthStart : person.joiningDate);
   const [amounts, setAmounts] = useState<Amounts>({
      basic: s ? String(s.basic) : '',
      houseRent: s ? String(s.houseRent) : '',
      medical: s ? String(s.medical) : '',
      conveyance: s ? String(s.conveyance) : '',
      otherAllowance: s ? String(s.otherAllowance) : '',
      monthlyTax: s ? String(s.monthlyTax) : '',
   });
   const [note, setNote] = useState('');
   const [removing, setRemoving] = useState<HistoryRow | null>(null);
   const num = (k: keyof Amounts) => Number(amounts[k] || 0);
   const gross = FIELDS.reduce((n, [k]) => n + num(k), 0);
   const valid =
      (Object.keys(amounts) as (keyof Amounts)[]).every((k) => Number.isInteger(num(k)) && num(k) >= 0) &&
      num('basic') > 0 &&
      !!effectiveFrom;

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
            <form
               id='salary-form'
               className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
               onSubmit={(e) => {
                  e.preventDefault();
                  if (!valid) return;
                  save.mutate({
                     employeeId: person.id,
                     effectiveFrom,
                     basic: num('basic'),
                     houseRent: num('houseRent'),
                     medical: num('medical'),
                     conveyance: num('conveyance'),
                     otherAllowance: num('otherAllowance'),
                     monthlyTax: num('monthlyTax'),
                     note: note.trim() || undefined,
                  });
               }}
            >
               <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='sal-from'>Starts from</Label>
                  <Input
                     id='sal-from'
                     type='date'
                     value={effectiveFrom}
                     onChange={(e) => setEffectiveFrom(e.target.value)}
                  />
                  <p className='text-xs text-muted-foreground'>
                     Payroll uses the salary in force at the end of each month.
                  </p>
               </div>
               <div className='grid grid-cols-2 gap-4'>
                  {FIELDS.map(([k, l]) => (
                     <div key={k} className='flex flex-col gap-1.5'>
                        <Label htmlFor={`sal-${k}`}>{l}</Label>
                        <Input
                           id={`sal-${k}`}
                           type='number'
                           min={0}
                           inputMode='numeric'
                           value={amounts[k]}
                           onChange={(e) => setAmounts((a) => ({ ...a, [k]: e.target.value }))}
                        />
                     </div>
                  ))}
                  <div className='flex flex-col gap-1.5'>
                     <Label htmlFor='sal-tax'>Monthly tax (TDS)</Label>
                     <Input
                        id='sal-tax'
                        type='number'
                        min={0}
                        inputMode='numeric'
                        value={amounts.monthlyTax}
                        onChange={(e) => setAmounts((a) => ({ ...a, monthlyTax: e.target.value }))}
                     />
                  </div>
               </div>
               <div className='flex items-center justify-between rounded-xl bg-accent px-4 py-3 text-accent-foreground'>
                  <span className='text-sm font-medium'>Gross per month</span>
                  <span className='text-lg font-extrabold tabular-nums'>{taka(gross)}</span>
               </div>
               <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='sal-note'>Note (optional)</Label>
                  <Input
                     id='sal-note'
                     maxLength={200}
                     placeholder='e.g. Annual increment, promotion'
                     value={note}
                     onChange={(e) => setNote(e.target.value)}
                  />
               </div>

               <div className='flex flex-col gap-2'>
                  <p className='text-sm font-semibold'>History</p>
                  {!history.data && <Skeleton className='h-16 rounded-xl' />}
                  {history.data?.length === 0 && (
                     <p className='text-sm text-muted-foreground'>No salary set yet.</p>
                  )}
                  <ul className='flex flex-col divide-y rounded-xl border'>
                     {history.data?.map((h) => (
                        <li key={h.id} className='flex items-center justify-between gap-3 px-3 py-2 text-sm'>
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
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={onClose}>
                  Cancel
               </Button>
               <Button type='submit' form='salary-form' disabled={!valid || save.isPending}>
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
