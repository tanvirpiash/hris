'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { formatDate } from '@/components/profile/value';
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
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlState } from '@/hooks/use-url-state';
import { minutesOf, type Rules } from '@/lib/calendar';
import { GENDERS, label, WEEKDAYS } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type LeaveType = RouterOutputs['settings']['leaveTypes'][number];
type Holiday = RouterOutputs['settings']['holidays'][number];
type Tab = 'rules' | 'leave' | 'holidays' | 'payroll';
type PayrollSettings = RouterOutputs['payroll']['settings'];

/** Rules, leave types and holidays feed attendance and leave maths: refresh those too. */
function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () =>
      Promise.all(
         [trpc.settings, trpc.attendance, trpc.leave].map((r) =>
            queryClient.invalidateQueries({ queryKey: r.pathKey() }),
         ),
      );
}

const TIME_ZONES: string[] = (() => {
   try {
      return Intl.supportedValuesOf('timeZone');
   } catch {
      return [];
   }
})();

/* ---------------------------------------------------------------------------------------------- */

function RulesForm({ initial }: { initial: Rules }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [form, setForm] = useState({
      ...initial,
      graceMinutes: String(initial.graceMinutes),
      fullDayHours: String(initial.fullDayHours),
   });
   const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
   const save = useMutation(
      trpc.settings.updateRules.mutationOptions({
         onSuccess: () => {
            toast.success('Work rules saved');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   const grace = Number(form.graceMinutes);
   const hours = Number(form.fullDayHours);
   const problems = [
      form.workDays.length === 0 && 'Pick at least one working day.',
      form.officeStart &&
         form.officeEnd &&
         minutesOf(form.officeEnd) <= minutesOf(form.officeStart) &&
         'Office hours must end after they start.',
      (!Number.isInteger(grace) || grace < 0 || grace > 240) && 'Grace period must be 0–240 minutes.',
      (!Number.isFinite(hours) || hours < 1 || hours > 24) && 'A full day must be 1–24 hours.',
      !form.timezone.trim() && 'Choose a time zone.',
   ].filter((p): p is string => typeof p === 'string');
   const dirty =
      JSON.stringify({ ...form, graceMinutes: grace, fullDayHours: hours }) !==
      JSON.stringify({ ...initial });

   return (
      <Card className='gap-6 rounded-2xl p-6 shadow-soft ring-border'>
         <fieldset className='flex flex-col gap-2'>
            <legend className='mb-2 text-sm font-medium'>Working days</legend>
            <div className='flex flex-wrap gap-2'>
               {WEEKDAYS.map(([v, l]) => {
                  const day = Number(v);
                  const on = form.workDays.includes(day);
                  return (
                     <button
                        key={v}
                        type='button'
                        aria-pressed={on}
                        onClick={() =>
                           set({
                              workDays: on
                                 ? form.workDays.filter((d) => d !== day)
                                 : [...form.workDays, day].toSorted((a, b) => a - b),
                           })
                        }
                        className={cn(
                           'h-9 rounded-full border px-4 text-sm font-medium transition-colors',
                           on
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'bg-card text-muted-foreground hover:bg-muted',
                        )}
                     >
                        {l.slice(0, 3)}
                     </button>
                  );
               })}
            </div>
            <p className='text-xs text-muted-foreground'>
               Other days count as the weekend: no attendance is expected and leave skips them.
            </p>
         </fieldset>

         <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='office-start'>Office opens</Label>
               <Input
                  id='office-start'
                  type='time'
                  value={form.officeStart}
                  onChange={(e) => set({ officeStart: e.target.value })}
               />
            </div>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='office-end'>Office closes</Label>
               <Input
                  id='office-end'
                  type='time'
                  value={form.officeEnd}
                  onChange={(e) => set({ officeEnd: e.target.value })}
               />
            </div>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='grace'>Grace period (minutes)</Label>
               <Input
                  id='grace'
                  type='number'
                  min={0}
                  max={240}
                  value={form.graceMinutes}
                  onChange={(e) => set({ graceMinutes: e.target.value })}
               />
            </div>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='full-day'>Full day (hours)</Label>
               <Input
                  id='full-day'
                  type='number'
                  min={1}
                  max={24}
                  step={0.5}
                  value={form.fullDayHours}
                  onChange={(e) => set({ fullDayHours: e.target.value })}
               />
            </div>
         </div>
         <p className='-mt-3 text-xs text-muted-foreground'>
            A check-in after {form.officeStart || '—'} plus the grace period counts as late.
         </p>

         <div className='flex max-w-sm flex-col gap-2'>
            <Label htmlFor='timezone'>Time zone</Label>
            <Input
               id='timezone'
               list='timezones'
               value={form.timezone}
               onChange={(e) => set({ timezone: e.target.value })}
            />
            <datalist id='timezones'>
               {TIME_ZONES.map((tz) => (
                  <option key={tz} value={tz} aria-label={tz} />
               ))}
            </datalist>
            <p className='text-xs text-muted-foreground'>Decides which calendar day a check-in belongs to.</p>
         </div>

         {problems.length > 0 && (
            <ul className='rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive'>
               {problems.map((p) => (
                  <li key={p}>{p}</li>
               ))}
            </ul>
         )}

         <div className='flex gap-2'>
            <Button
               className='rounded-full'
               disabled={!dirty || problems.length > 0 || save.isPending}
               onClick={() =>
                  save.mutate({
                     ...form,
                     timezone: form.timezone.trim(),
                     graceMinutes: grace,
                     fullDayHours: hours,
                  })
               }
            >
               {save.isPending && <Loader2 className='animate-spin' />}
               Save rules
            </Button>
            {dirty && (
               <Button
                  variant='ghost'
                  className='rounded-full'
                  onClick={() =>
                     setForm({
                        ...initial,
                        graceMinutes: String(initial.graceMinutes),
                        fullDayHours: String(initial.fullDayHours),
                     })
                  }
               >
                  Discard changes
               </Button>
            )}
         </div>
      </Card>
   );
}

function WorkRules() {
   const trpc = useTRPC();
   const { data, dataUpdatedAt } = useQuery(trpc.settings.rules.queryOptions());
   if (!data) return <Skeleton className='h-96 rounded-2xl' />;
   // Re-mount after a save so the form starts from what the server stored.
   return <RulesForm key={dataUpdatedAt} initial={data} />;
}

/* ---------------------------------------------------------------------------------------------- */

function LeaveTypeDialog({ type, onClose }: { type: LeaveType | null; onClose: () => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [form, setForm] = useState({ name: '', allowance: '', unlimited: false, active: true });
   const [shownFor, setShownFor] = useState<number | null>(null);
   // Load the row into the form whenever a different leave type is opened.
   if (type && shownFor !== type.id) {
      setShownFor(type.id);
      setForm({
         name: type.name,
         allowance: type.yearlyAllowance === null ? '' : String(type.yearlyAllowance),
         unlimited: type.yearlyAllowance === null,
         active: type.active,
      });
   }
   const close = () => {
      setShownFor(null);
      onClose();
   };
   const save = useMutation(
      trpc.settings.updateLeaveType.mutationOptions({
         onSuccess: () => {
            toast.success('Leave type saved');
            void refresh();
            close();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const allowance = Number(form.allowance);
   const allowanceOk =
      form.unlimited ||
      (form.allowance !== '' && Number.isInteger(allowance) && allowance >= 0 && allowance <= 365);
   const nameOk = form.name.trim().length >= 2;

   return (
      <Dialog open={type !== null} onOpenChange={(o) => !o && close()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>Edit {type?.name}</DialogTitle>
               <DialogDescription>
                  Changing the allowance applies to this year’s balances straight away.
               </DialogDescription>
            </DialogHeader>
            <div className='flex flex-col gap-4'>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='lt-name'>Name</Label>
                  <Input
                     id='lt-name'
                     value={form.name}
                     maxLength={60}
                     onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
               </div>
               <div className='flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                  <Label htmlFor='lt-unlimited'>No yearly limit</Label>
                  <Switch
                     id='lt-unlimited'
                     checked={form.unlimited}
                     onCheckedChange={(v) => setForm((f) => ({ ...f, unlimited: v }))}
                  />
               </div>
               {!form.unlimited && (
                  <div className='flex flex-col gap-2'>
                     <Label htmlFor='lt-allowance'>Days per year</Label>
                     <Input
                        id='lt-allowance'
                        type='number'
                        min={0}
                        max={365}
                        value={form.allowance}
                        aria-invalid={!allowanceOk}
                        onChange={(e) => setForm((f) => ({ ...f, allowance: e.target.value }))}
                     />
                  </div>
               )}
               <div className='flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                  <span>
                     <Label htmlFor='lt-active'>Available to request</Label>
                     <span className='block text-xs font-normal text-muted-foreground'>
                        Turning it off hides it from new requests; past leave is kept.
                     </span>
                  </span>
                  <Switch
                     id='lt-active'
                     checked={form.active}
                     onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))}
                  />
               </div>
            </div>
            <DialogFooter>
               <Button variant='outline' className='rounded-full' onClick={close}>
                  Cancel
               </Button>
               <Button
                  className='rounded-full'
                  disabled={!type || !nameOk || !allowanceOk || save.isPending}
                  onClick={() =>
                     type &&
                     save.mutate({
                        id: type.id,
                        name: form.name.trim(),
                        yearlyAllowance: form.unlimited ? null : allowance,
                        active: form.active,
                     })
                  }
               >
                  {save.isPending && <Loader2 className='animate-spin' />}
                  Save
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

function LeaveTypes() {
   const trpc = useTRPC();
   const { data } = useQuery(trpc.settings.leaveTypes.queryOptions());
   const [editing, setEditing] = useState<LeaveType | null>(null);
   return (
      <Card className='gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border'>
         <Table>
            <TableHeader className='bg-muted/60'>
               <TableRow className='hover:bg-transparent'>
                  {['Leave type', 'Days per year', 'Paid', 'Who can take it', 'Status', ''].map((h) => (
                     <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                        {h}
                     </TableHead>
                  ))}
               </TableRow>
            </TableHeader>
            <TableBody>
               {!data &&
                  Array.from({ length: 5 }, (_, i) => (
                     <TableRow key={i}>
                        <TableCell colSpan={6}>
                           <Skeleton className='h-6' />
                        </TableCell>
                     </TableRow>
                  ))}
               {data?.map((t) => (
                  <TableRow key={t.id} className={cn(!t.active && 'text-muted-foreground')}>
                     <TableCell className='font-semibold'>
                        <span className='inline-flex items-center gap-2'>
                           <span className='size-2.5 rounded-full' style={{ background: t.color }} />
                           {t.name}
                        </span>
                     </TableCell>
                     <TableCell className='tabular-nums'>{t.yearlyAllowance ?? 'No limit'}</TableCell>
                     <TableCell>{t.paid ? 'Paid' : 'Unpaid'}</TableCell>
                     <TableCell>{t.onlyFor ? `${label(GENDERS, t.onlyFor)} only` : 'Everyone'}</TableCell>
                     <TableCell>
                        <Badge
                           className={cn(
                              'rounded-full border-0',
                              t.active ? 'bg-success/12 text-success' : 'bg-muted text-muted-foreground',
                           )}
                        >
                           {t.active ? 'Active' : 'Off'}
                        </Badge>
                     </TableCell>
                     <TableCell className='text-right'>
                        <Button
                           variant='ghost'
                           size='sm'
                           className='rounded-full'
                           onClick={() => setEditing(t)}
                        >
                           <Pencil />
                           Edit
                        </Button>
                     </TableCell>
                  </TableRow>
               ))}
            </TableBody>
         </Table>
         <LeaveTypeDialog type={editing} onClose={() => setEditing(null)} />
      </Card>
   );
}

/* ---------------------------------------------------------------------------------------------- */

const weekday = (iso: string) =>
   new Date(`${iso}T00:00:00Z`).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });

function HolidayDialog({
   holiday,
   onClose,
}: {
   /** `undefined` = closed, `null` = new holiday. */
   holiday: Holiday | null | undefined;
   onClose: () => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [form, setForm] = useState({ date: '', name: '' });
   const [shownFor, setShownFor] = useState<Holiday | null | undefined>(undefined);
   if (holiday !== shownFor) {
      setShownFor(holiday);
      if (holiday !== undefined)
         setForm(holiday ? { date: holiday.date, name: holiday.name } : { date: '', name: '' });
   }
   const save = useMutation(
      trpc.settings.saveHoliday.mutationOptions({
         onSuccess: () => {
            toast.success(holiday ? 'Holiday updated' : 'Holiday added');
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Dialog open={holiday !== undefined} onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>{holiday ? 'Edit holiday' : 'Add a holiday'}</DialogTitle>
               <DialogDescription>
                  Nobody is expected at work, and leave requests don’t count the day.
               </DialogDescription>
            </DialogHeader>
            <form
               id='holiday-form'
               className='flex flex-col gap-4'
               onSubmit={(e) => {
                  e.preventDefault();
                  save.mutate({ id: holiday?.id, date: form.date, name: form.name.trim() });
               }}
            >
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='holiday-date'>Date</Label>
                  <Input
                     id='holiday-date'
                     type='date'
                     required
                     value={form.date}
                     onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  />
               </div>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='holiday-name'>Name</Label>
                  <Input
                     id='holiday-name'
                     required
                     minLength={2}
                     maxLength={80}
                     placeholder='e.g. Victory Day'
                     value={form.name}
                     onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
               </div>
            </form>
            <DialogFooter>
               <Button variant='outline' className='rounded-full' onClick={onClose}>
                  Cancel
               </Button>
               <Button type='submit' form='holiday-form' className='rounded-full' disabled={save.isPending}>
                  {save.isPending && <Loader2 className='animate-spin' />}
                  {holiday ? 'Save' : 'Add holiday'}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

function Holidays() {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [params, setParams] = useUrlState();
   const [now] = useState(() => new Date());
   const thisYear = now.getFullYear();
   const year = Number(params.get('year')) || thisYear;
   const { data, isFetching } = useQuery(trpc.settings.holidays.queryOptions({ year }));
   const [editing, setEditing] = useState<Holiday | null | undefined>(undefined);
   const [removing, setRemoving] = useState<Holiday | null>(null);
   const remove = useMutation(
      trpc.settings.removeHoliday.mutationOptions({
         onSuccess: () => {
            toast.success('Holiday removed');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const today = now.toISOString().slice(0, 10);

   return (
      <div className='flex flex-col gap-4'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex items-center gap-2'>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  aria-label='Previous year'
                  disabled={year <= 2000}
                  onClick={() => setParams({ year: String(year - 1) })}
               >
                  <ChevronLeft />
               </Button>
               <span className='w-14 text-center text-lg font-bold tabular-nums'>{year}</span>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  aria-label='Next year'
                  disabled={year >= 2100}
                  onClick={() => setParams({ year: String(year + 1) })}
               >
                  <ChevronRight />
               </Button>
               {year !== thisYear && (
                  <Button variant='ghost' className='rounded-full' onClick={() => setParams({ year: null })}>
                     This year
                  </Button>
               )}
            </div>
            <Button className='rounded-full' onClick={() => setEditing(null)}>
               <Plus />
               Add holiday
            </Button>
         </div>

         {data && data.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No holidays in {year}</EmptyTitle>
                  <EmptyDescription>Add public holidays so attendance and leave skip them.</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <Card
               className={cn(
                  'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
                  isFetching && 'opacity-70',
               )}
            >
               <Table>
                  <TableHeader className='bg-muted/60'>
                     <TableRow className='hover:bg-transparent'>
                        {['Date', 'Day', 'Holiday', ''].map((h) => (
                           <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                              {h}
                           </TableHead>
                        ))}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                     {!data &&
                        Array.from({ length: 6 }, (_, i) => (
                           <TableRow key={i}>
                              <TableCell colSpan={4}>
                                 <Skeleton className='h-6' />
                              </TableCell>
                           </TableRow>
                        ))}
                     {data?.map((h) => (
                        <TableRow key={h.id} className={cn(h.date < today && 'text-muted-foreground')}>
                           <TableCell className='whitespace-nowrap tabular-nums'>
                              {formatDate(h.date)}
                           </TableCell>
                           <TableCell>{weekday(h.date)}</TableCell>
                           <TableCell className='font-medium'>{h.name}</TableCell>
                           <TableCell className='text-right whitespace-nowrap'>
                              <Button
                                 variant='ghost'
                                 size='icon-sm'
                                 className='rounded-full'
                                 aria-label={`Edit ${h.name}`}
                                 onClick={() => setEditing(h)}
                              >
                                 <Pencil />
                              </Button>
                              <Button
                                 variant='ghost'
                                 size='icon-sm'
                                 className='rounded-full text-destructive'
                                 aria-label={`Remove ${h.name}`}
                                 onClick={() => setRemoving(h)}
                              >
                                 <Trash2 />
                              </Button>
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </Card>
         )}

         <HolidayDialog holiday={editing} onClose={() => setEditing(undefined)} />
         <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                     {removing && formatDate(removing.date)} becomes a normal working day again.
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
      </div>
   );
}

/* ---------------------------------------------------------------------------------------------- */

function PayrollForm({ initial }: { initial: PayrollSettings }) {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const blank = {
      ...initial,
      latesPerDay: String(initial.latesPerDay),
      pfPercent: String(initial.pfPercent),
      loanMaxMultiple: String(initial.loanMaxMultiple),
      loanMaxInstallments: String(initial.loanMaxInstallments),
      advanceMaxPercent: String(initial.advanceMaxPercent),
      loanInterestPercent: String(initial.loanInterestPercent),
   };
   const [form, setForm] = useState(blank);
   const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
   const save = useMutation(
      trpc.payroll.updateSettings.mutationOptions({
         onSuccess: () => {
            toast.success('Payroll rules saved');
            void queryClient.invalidateQueries({ queryKey: trpc.payroll.pathKey() });
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const lates = Number(form.latesPerDay);
   const pf = Number(form.pfPercent);
   const loanMultiple = Number(form.loanMaxMultiple);
   const loanInstallments = Number(form.loanMaxInstallments);
   const advancePercent = Number(form.advanceMaxPercent);
   const interest = Number(form.loanInterestPercent);
   const problems = [
      (!Number.isInteger(lates) || lates < 0 || lates > 31) &&
         'Late arrivals must be a whole number from 0 to 31.',
      (!Number.isFinite(pf) || pf < 0 || pf > 50) && 'Provident fund must be 0–50%.',
      (form.loanMaxMultiple === '' ||
         !Number.isFinite(loanMultiple) ||
         loanMultiple < 0 ||
         loanMultiple > 24) &&
         'Largest loan must be 0–24 × monthly gross.',
      (!Number.isInteger(loanInstallments) || loanInstallments < 1 || loanInstallments > 60) &&
         'Instalments must be a whole number from 1 to 60.',
      (form.advanceMaxPercent === '' ||
         !Number.isInteger(advancePercent) ||
         advancePercent < 0 ||
         advancePercent > 100) &&
         'Largest advance must be a whole number from 0 to 100%.',
      (form.loanInterestPercent === '' || !Number.isFinite(interest) || interest < 0 || interest > 50) &&
         'Loan interest must be 0–50% a year.',
   ].filter((p): p is string => typeof p === 'string');
   const dirty =
      lates !== initial.latesPerDay ||
      pf !== initial.pfPercent ||
      form.deductAbsence !== initial.deductAbsence ||
      form.dayBasis !== initial.dayBasis ||
      loanMultiple !== initial.loanMaxMultiple ||
      loanInstallments !== initial.loanMaxInstallments ||
      advancePercent !== initial.advanceMaxPercent ||
      interest !== initial.loanInterestPercent;
   const BASES = [
      { value: 'calendar', title: 'Calendar days', hint: 'Gross ÷ days in the month' },
      { value: 'working', title: 'Working days', hint: 'Gross ÷ the month’s working days' },
   ] as const;

   return (
      <Card className='gap-6 rounded-2xl p-6 shadow-soft ring-border'>
         <div className='grid gap-6 md:grid-cols-2'>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='lates-per-day'>Deduct one day for every N late arrivals</Label>
               <Input
                  id='lates-per-day'
                  type='number'
                  min={0}
                  max={31}
                  value={form.latesPerDay}
                  onChange={(e) => set({ latesPerDay: e.target.value })}
               />
               <p className='text-xs text-muted-foreground'>
                  {lates > 0
                     ? `Every ${lates} late arrivals in a month cost one day’s pay.`
                     : '0 = late arrivals are never deducted.'}
               </p>
            </div>
            <div className='flex flex-col gap-2'>
               <Label htmlFor='pf-percent'>Provident fund (% of basic)</Label>
               <Input
                  id='pf-percent'
                  type='number'
                  min={0}
                  max={50}
                  step={0.5}
                  value={form.pfPercent}
                  onChange={(e) => set({ pfPercent: e.target.value })}
               />
               <p className='text-xs text-muted-foreground'>0 = no provident fund deduction.</p>
            </div>
         </div>

         <div className='flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
            <span>
               <Label htmlFor='deduct-absence'>Deduct unauthorised absences</Label>
               <span className='block text-xs font-normal text-muted-foreground'>
                  One day’s pay for each working day missed without approved leave.
               </span>
            </span>
            <Switch
               id='deduct-absence'
               checked={form.deductAbsence}
               onCheckedChange={(v) => set({ deductAbsence: v })}
            />
         </div>

         <fieldset className='flex flex-col gap-2'>
            <legend className='mb-2 text-sm font-medium'>One day’s pay</legend>
            <div className='grid gap-2 sm:grid-cols-2'>
               {BASES.map((b) => (
                  <button
                     key={b.value}
                     type='button'
                     aria-pressed={form.dayBasis === b.value}
                     onClick={() => set({ dayBasis: b.value })}
                     className={cn(
                        'rounded-xl border px-4 py-3 text-left transition-colors',
                        form.dayBasis === b.value
                           ? 'border-primary bg-primary/8 ring-1 ring-primary'
                           : 'bg-card hover:bg-muted',
                     )}
                  >
                     <span className='block text-sm font-semibold'>{b.title}</span>
                     <span className='block text-xs text-muted-foreground'>{b.hint}</span>
                  </button>
               ))}
            </div>
            <p className='text-xs text-muted-foreground'>
               Used for unpaid leave, absences and late-arrival deductions.
            </p>
         </fieldset>

         <fieldset className='flex flex-col gap-3'>
            <legend className='mb-2 text-sm font-medium'>Loans and advances</legend>
            <div className='grid gap-6 md:grid-cols-2'>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='loan-multiple'>Largest loan (× monthly gross)</Label>
                  <Input
                     id='loan-multiple'
                     type='number'
                     min={0}
                     max={24}
                     step={0.5}
                     value={form.loanMaxMultiple}
                     onChange={(e) => set({ loanMaxMultiple: e.target.value })}
                  />
                  <p className='text-xs text-muted-foreground'>
                     {loanMultiple > 0
                        ? `Employees can borrow up to ${loanMultiple}× their monthly gross.`
                        : '0 turns salary loans off.'}
                  </p>
               </div>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='loan-installments'>Most monthly instalments</Label>
                  <Input
                     id='loan-installments'
                     type='number'
                     min={1}
                     max={60}
                     value={form.loanMaxInstallments}
                     onChange={(e) => set({ loanMaxInstallments: e.target.value })}
                  />
                  <p className='text-xs text-muted-foreground'>
                     Repaid from payroll; one instalment is at most half the gross pay.
                  </p>
               </div>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='advance-percent-max'>Largest salary advance (% of monthly gross)</Label>
                  <Input
                     id='advance-percent-max'
                     type='number'
                     min={0}
                     max={100}
                     value={form.advanceMaxPercent}
                     onChange={(e) => set({ advanceMaxPercent: e.target.value })}
                  />
                  <p className='text-xs text-muted-foreground'>
                     {advancePercent > 0
                        ? `Up to ${advancePercent}% of a month’s salary early, deducted in full from that month’s pay.`
                        : '0 turns salary advances off.'}
                  </p>
               </div>
               <div className='flex flex-col gap-2'>
                  <Label htmlFor='loan-interest'>Yearly interest on loans (%)</Label>
                  <Input
                     id='loan-interest'
                     type='number'
                     min={0}
                     max={50}
                     step={0.5}
                     value={form.loanInterestPercent}
                     onChange={(e) => set({ loanInterestPercent: e.target.value })}
                  />
                  <p className='text-xs text-muted-foreground'>
                     {interest > 0
                        ? `Flat ${interest}% a year on the amount borrowed, spread over the instalments. Applies to new loans only.`
                        : '0 = interest-free. Applies to new loans only; advances never carry interest.'}
                  </p>
               </div>
            </div>
         </fieldset>

         <p className='rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'>
            Changes apply to drafts when they’re recalculated; finalized payrolls don’t change.
         </p>

         {problems.length > 0 && (
            <ul className='rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive'>
               {problems.map((p) => (
                  <li key={p}>{p}</li>
               ))}
            </ul>
         )}

         <div className='flex gap-2'>
            <Button
               className='rounded-full'
               disabled={!dirty || problems.length > 0 || save.isPending}
               onClick={() =>
                  save.mutate({
                     latesPerDay: lates,
                     deductAbsence: form.deductAbsence,
                     pfPercent: pf,
                     dayBasis: form.dayBasis,
                     loanMaxMultiple: loanMultiple,
                     loanMaxInstallments: loanInstallments,
                     advanceMaxPercent: advancePercent,
                     loanInterestPercent: interest,
                  })
               }
            >
               {save.isPending && <Loader2 className='animate-spin' />}
               Save payroll rules
            </Button>
            {dirty && (
               <Button variant='ghost' className='rounded-full' onClick={() => setForm(blank)}>
                  Discard changes
               </Button>
            )}
         </div>
      </Card>
   );
}

function PayrollRules() {
   const trpc = useTRPC();
   const { data, dataUpdatedAt } = useQuery(trpc.payroll.settings.queryOptions());
   if (!data) return <Skeleton className='h-96 rounded-2xl' />;
   // Re-mount after a save so the form starts from what the server stored.
   return <PayrollForm key={dataUpdatedAt} initial={data} />;
}

/* ---------------------------------------------------------------------------------------------- */

export function SettingsView() {
   const [params, setParams] = useUrlState();
   const requested = params.get('tab');
   const tab: Tab =
      requested === 'leave' || requested === 'holidays' || requested === 'payroll' ? requested : 'rules';
   return (
      <div className='flex flex-col gap-6'>
         <div>
            <p className='eyebrow text-primary'>Company</p>
            <h1 className='text-3xl font-extrabold'>Settings</h1>
            <p className='text-muted-foreground'>Work hours, leave types and public holidays.</p>
         </div>
         <Tabs
            value={tab}
            onValueChange={(v) => setParams({ tab: v === 'rules' ? null : String(v), year: null })}
         >
            <TabsList>
               <TabsTrigger value='rules'>Work rules</TabsTrigger>
               <TabsTrigger value='leave'>Leave types</TabsTrigger>
               <TabsTrigger value='holidays'>Holidays</TabsTrigger>
               <TabsTrigger value='payroll'>Payroll</TabsTrigger>
            </TabsList>
         </Tabs>
         {tab === 'rules' && <WorkRules />}
         {tab === 'leave' && <LeaveTypes />}
         {tab === 'holidays' && <Holidays />}
         {tab === 'payroll' && <PayrollRules />}
      </div>
   );
}
