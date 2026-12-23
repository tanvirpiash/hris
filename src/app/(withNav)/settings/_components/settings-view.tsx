'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { DatePicker, TimePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { TimezonePicker } from '@/components/ui/timezone-picker';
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

/* ---------------------------------------------------------------------------------------------- */

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');

/** A number typed into an input: kept as a string in the form, validated and converted on submit. */
const numberText = (required: string, n: z.ZodType<number, string>) =>
   z.string().trim().min(1, required).pipe(n);

/** Mirrors `settings.updateRules` on the server. */
const rulesSchema = z
   .object({
      workDays: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one working day.'),
      officeStart: time,
      officeEnd: time,
      graceMinutes: numberText(
         'Enter the grace period.',
         z.coerce
            .number<string>()
            .int('Grace period must be 0–240 minutes.')
            .min(0, 'Grace period must be 0–240 minutes.')
            .max(240, 'Grace period must be 0–240 minutes.'),
      ),
      fullDayHours: numberText(
         'Enter the hours in a full day.',
         z.coerce
            .number<string>()
            .min(1, 'A full day must be 1–24 hours.')
            .max(24, 'A full day must be 1–24 hours.'),
      ),
      timezone: z.string().trim().min(1, 'Choose a time zone.'),
   })
   .refine((r) => minutesOf(r.officeEnd) > minutesOf(r.officeStart), {
      message: 'Office hours must end after they start.',
      path: ['officeEnd'],
   });

const rulesValues = (r: Rules): z.input<typeof rulesSchema> => ({
   ...r,
   graceMinutes: String(r.graceMinutes),
   fullDayHours: String(r.fullDayHours),
});

function RulesForm({ initial }: { initial: Rules }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const form = useForm<z.input<typeof rulesSchema>, unknown, z.output<typeof rulesSchema>>({
      resolver: zodResolver(rulesSchema),
      defaultValues: rulesValues(initial),
   });
   const save = useMutation(
      trpc.settings.updateRules.mutationOptions({
         onSuccess: () => {
            toast.success('Work rules saved');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const dirty = form.formState.isDirty;
   const officeStart = form.watch('officeStart');

   return (
      <Form {...form}>
         <Card className='gap-6 rounded-2xl p-6 shadow-soft ring-border'>
            <form id='rules-form' className='contents' onSubmit={form.handleSubmit((v) => save.mutate(v))}>
               <FormField
                  control={form.control}
                  name='workDays'
                  render={({ field }) => (
                     <FormItem className='gap-0'>
                        <fieldset className='flex flex-col gap-2'>
                           <legend className='mb-2 text-sm font-medium'>Working days</legend>
                           <div className='flex flex-wrap gap-2'>
                              {WEEKDAYS.map(([v, l]) => {
                                 const day = Number(v);
                                 const on = field.value.includes(day);
                                 return (
                                    <button
                                       key={v}
                                       type='button'
                                       aria-pressed={on}
                                       onClick={() =>
                                          field.onChange(
                                             on
                                                ? field.value.filter((d) => d !== day)
                                                : [...field.value, day].toSorted((a, b) => a - b),
                                          )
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
                        <FormMessage className='mt-2' />
                     </FormItem>
                  )}
               />

               <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                  <FormField
                     control={form.control}
                     name='officeStart'
                     render={({ field, fieldState }) => (
                        <FormItem>
                           <Label htmlFor='office-start'>Office opens</Label>
                           <FormControl>
                              <TimePicker
                                 id='office-start'
                                 aria-label='Office opens'
                                 step={15}
                                 invalid={!!fieldState.error}
                                 value={field.value}
                                 onChange={field.onChange}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='officeEnd'
                     render={({ field, fieldState }) => (
                        <FormItem>
                           <Label htmlFor='office-end'>Office closes</Label>
                           <FormControl>
                              <TimePicker
                                 id='office-end'
                                 aria-label='Office closes'
                                 step={15}
                                 invalid={!!fieldState.error}
                                 value={field.value}
                                 onChange={field.onChange}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='graceMinutes'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='grace'>Grace period (minutes)</Label>
                           <FormControl>
                              <Input id='grace' type='number' min={0} max={240} {...field} />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='fullDayHours'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='full-day'>Full day (hours)</Label>
                           <FormControl>
                              <Input id='full-day' type='number' min={1} max={24} step={0.5} {...field} />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </div>
               <p className='-mt-3 text-xs text-muted-foreground'>
                  A check-in after {officeStart || '—'} plus the grace period counts as late.
               </p>

               <FormField
                  control={form.control}
                  name='timezone'
                  render={({ field, fieldState }) => (
                     <FormItem className='max-w-sm'>
                        <Label htmlFor='timezone'>Time zone</Label>
                        <FormControl>
                           <TimezonePicker
                              id='timezone'
                              invalid={!!fieldState.error}
                              value={field.value}
                              onChange={field.onChange}
                           />
                        </FormControl>
                        <p className='text-xs text-muted-foreground'>
                           Decides which calendar day a check-in belongs to.
                        </p>
                        <FormMessage />
                     </FormItem>
                  )}
               />

               <div className='flex gap-2'>
                  <Button type='submit' className='rounded-full' disabled={!dirty || save.isPending}>
                     {save.isPending && <Loader2 className='animate-spin' />}
                     Save rules
                  </Button>
                  {dirty && (
                     <Button
                        type='button'
                        variant='ghost'
                        className='rounded-full'
                        onClick={() => form.reset(rulesValues(initial))}
                     >
                        Discard changes
                     </Button>
                  )}
               </div>
            </form>
         </Card>
      </Form>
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

/** Mirrors `settings.updateLeaveType` (the allowance is only needed when there's a limit). */
const leaveTypeSchema = z
   .object({
      name: z.string().trim().min(2, 'At least 2 characters.').max(60, 'At most 60 characters.'),
      unlimited: z.boolean(),
      allowance: z.string().trim(),
      active: z.boolean(),
   })
   .superRefine((v, ctx) => {
      if (v.unlimited) return;
      const n = Number(v.allowance);
      if (v.allowance === '' || !Number.isInteger(n) || n < 0 || n > 365) {
         ctx.addIssue({
            code: 'custom',
            message: 'Days per year must be a whole number from 0 to 365.',
            path: ['allowance'],
         });
      }
   })
   .transform((v) => ({
      name: v.name,
      yearlyAllowance: v.unlimited ? null : Number(v.allowance),
      active: v.active,
   }));

const leaveTypeValues = (t: LeaveType | null): z.input<typeof leaveTypeSchema> => ({
   name: t?.name ?? '',
   allowance: t?.yearlyAllowance == null ? '' : String(t.yearlyAllowance),
   unlimited: t ? t.yearlyAllowance === null : false,
   active: t?.active ?? true,
});

function LeaveTypeDialog({ type, onClose }: { type: LeaveType | null; onClose: () => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const form = useForm<z.input<typeof leaveTypeSchema>, unknown, z.output<typeof leaveTypeSchema>>({
      resolver: zodResolver(leaveTypeSchema),
      defaultValues: leaveTypeValues(type),
   });
   // Load the row into the form whenever a different leave type is opened.
   useEffect(() => {
      if (type) form.reset(leaveTypeValues(type));
   }, [type, form]);
   const save = useMutation(
      trpc.settings.updateLeaveType.mutationOptions({
         onSuccess: () => {
            toast.success('Leave type saved');
            void refresh();
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const unlimited = form.watch('unlimited');

   return (
      <Dialog open={type !== null} onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>Edit {type?.name}</DialogTitle>
               <DialogDescription>
                  Changing the allowance applies to this year’s balances straight away.
               </DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  id='leave-type-form'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit((v) => type && save.mutate({ id: type.id, ...v }))}
               >
                  <FormField
                     control={form.control}
                     name='name'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='lt-name'>Name</Label>
                           <FormControl>
                              <Input id='lt-name' maxLength={60} {...field} />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='unlimited'
                     render={({ field }) => (
                        <FormItem className='flex-row items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                           <Label htmlFor='lt-unlimited'>No yearly limit</Label>
                           <FormControl>
                              <Switch
                                 id='lt-unlimited'
                                 checked={field.value}
                                 onCheckedChange={field.onChange}
                              />
                           </FormControl>
                        </FormItem>
                     )}
                  />
                  {!unlimited && (
                     <FormField
                        control={form.control}
                        name='allowance'
                        render={({ field }) => (
                           <FormItem>
                              <Label htmlFor='lt-allowance'>Days per year</Label>
                              <FormControl>
                                 <Input id='lt-allowance' type='number' min={0} max={365} {...field} />
                              </FormControl>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                  )}
                  <FormField
                     control={form.control}
                     name='active'
                     render={({ field }) => (
                        <FormItem className='flex-row items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                           <span>
                              <Label htmlFor='lt-active'>Available to request</Label>
                              <span className='block text-xs font-normal text-muted-foreground'>
                                 Turning it off hides it from new requests; past leave is kept.
                              </span>
                           </span>
                           <FormControl>
                              <Switch id='lt-active' checked={field.value} onCheckedChange={field.onChange} />
                           </FormControl>
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <DialogFooter>
               <Button variant='outline' className='rounded-full' onClick={onClose}>
                  Cancel
               </Button>
               <Button
                  type='submit'
                  form='leave-type-form'
                  className='rounded-full'
                  disabled={!type || save.isPending}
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

/** Mirrors `settings.saveHoliday`. */
const holidaySchema = z.object({
   date: z.iso.date('Pick the date of the holiday.'),
   name: z.string().trim().min(2, 'Name the holiday').max(80, 'At most 80 characters.'),
});
type HolidayValues = z.infer<typeof holidaySchema>;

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
   const form = useForm<HolidayValues>({
      resolver: zodResolver(holidaySchema),
      defaultValues: { date: '', name: '' },
   });
   // Opening it (for a holiday, or empty for a new one) starts from that holiday's values.
   useEffect(() => {
      if (holiday !== undefined)
         form.reset(holiday ? { date: holiday.date, name: holiday.name } : { date: '', name: '' });
   }, [holiday, form]);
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
            <Form {...form}>
               <form
                  id='holiday-form'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit((v) => save.mutate({ id: holiday?.id, ...v }))}
               >
                  <FormField
                     control={form.control}
                     name='date'
                     render={({ field, fieldState }) => (
                        <FormItem>
                           <Label htmlFor='holiday-date'>Date</Label>
                           <FormControl>
                              <DatePicker
                                 id='holiday-date'
                                 invalid={!!fieldState.error}
                                 value={field.value}
                                 onChange={field.onChange}
                                 onBlur={field.onBlur}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='name'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='holiday-name'>Name</Label>
                           <FormControl>
                              <Input
                                 id='holiday-name'
                                 maxLength={80}
                                 placeholder='e.g. Victory Day'
                                 {...field}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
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

/** Mirrors `payroll.updateSettings`. */
const payrollSchema = z.object({
   latesPerDay: numberText(
      'Enter 0 to never deduct lates.',
      z.coerce
         .number<string>()
         .int('Late arrivals must be a whole number from 0 to 31.')
         .min(0, 'Late arrivals must be a whole number from 0 to 31.')
         .max(31, 'Late arrivals must be a whole number from 0 to 31.'),
   ),
   deductAbsence: z.boolean(),
   pfPercent: numberText(
      'Enter 0 for no provident fund.',
      z.coerce
         .number<string>()
         .min(0, 'Provident fund must be 0–50%.')
         .max(50, 'Provident fund must be 0–50%.'),
   ),
   dayBasis: z.enum(['calendar', 'working']),
   loanMaxMultiple: numberText(
      'Enter 0 to turn loans off.',
      z.coerce
         .number<string>()
         .min(0, 'Largest loan must be 0–24 × monthly gross.')
         .max(24, 'Largest loan must be 0–24 × monthly gross.'),
   ),
   loanMaxInstallments: numberText(
      'Enter the most instalments.',
      z.coerce
         .number<string>()
         .int('Instalments must be a whole number from 1 to 60.')
         .min(1, 'Instalments must be a whole number from 1 to 60.')
         .max(60, 'Instalments must be a whole number from 1 to 60.'),
   ),
   advanceMaxPercent: numberText(
      'Enter 0 to turn advances off.',
      z.coerce
         .number<string>()
         .int('Largest advance must be a whole number from 0 to 100%.')
         .min(0, 'Largest advance must be a whole number from 0 to 100%.')
         .max(100, 'Largest advance must be a whole number from 0 to 100%.'),
   ),
   loanInterestPercent: numberText(
      'Enter 0 for interest-free loans.',
      z.coerce
         .number<string>()
         .min(0, 'Loan interest must be 0–50% a year.')
         .max(50, 'Loan interest must be 0–50% a year.'),
   ),
});

const payrollValues = (p: PayrollSettings): z.input<typeof payrollSchema> => ({
   latesPerDay: String(p.latesPerDay),
   deductAbsence: p.deductAbsence,
   pfPercent: String(p.pfPercent),
   dayBasis: p.dayBasis,
   loanMaxMultiple: String(p.loanMaxMultiple),
   loanMaxInstallments: String(p.loanMaxInstallments),
   advanceMaxPercent: String(p.advanceMaxPercent),
   loanInterestPercent: String(p.loanInterestPercent),
});

function PayrollForm({ initial }: { initial: PayrollSettings }) {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const form = useForm<z.input<typeof payrollSchema>, unknown, z.output<typeof payrollSchema>>({
      resolver: zodResolver(payrollSchema),
      defaultValues: payrollValues(initial),
   });
   const save = useMutation(
      trpc.payroll.updateSettings.mutationOptions({
         onSuccess: () => {
            toast.success('Payroll rules saved');
            void queryClient.invalidateQueries({ queryKey: trpc.payroll.pathKey() });
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const dirty = form.formState.isDirty;
   // Live values for the hints under the fields.
   const lates = Number(form.watch('latesPerDay'));
   const loanMultiple = Number(form.watch('loanMaxMultiple'));
   const advancePercent = Number(form.watch('advanceMaxPercent'));
   const interest = Number(form.watch('loanInterestPercent'));
   const BASES = [
      { value: 'calendar', title: 'Calendar days', hint: 'Gross ÷ days in the month' },
      { value: 'working', title: 'Working days', hint: 'Gross ÷ the month’s working days' },
   ] as const;

   return (
      <Form {...form}>
         <Card className='gap-6 rounded-2xl p-6 shadow-soft ring-border'>
            <form
               id='payroll-rules-form'
               className='contents'
               onSubmit={form.handleSubmit((v) => save.mutate(v))}
            >
               <div className='grid gap-6 md:grid-cols-2'>
                  <FormField
                     control={form.control}
                     name='latesPerDay'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='lates-per-day'>Deduct one day for every N late arrivals</Label>
                           <FormControl>
                              <Input id='lates-per-day' type='number' min={0} max={31} {...field} />
                           </FormControl>
                           <p className='text-xs text-muted-foreground'>
                              {lates > 0
                                 ? `Every ${lates} late arrivals in a month cost one day’s pay.`
                                 : '0 = late arrivals are never deducted.'}
                           </p>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name='pfPercent'
                     render={({ field }) => (
                        <FormItem>
                           <Label htmlFor='pf-percent'>Provident fund (% of basic)</Label>
                           <FormControl>
                              <Input id='pf-percent' type='number' min={0} max={50} step={0.5} {...field} />
                           </FormControl>
                           <p className='text-xs text-muted-foreground'>0 = no provident fund deduction.</p>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </div>

               <FormField
                  control={form.control}
                  name='deductAbsence'
                  render={({ field }) => (
                     <FormItem className='flex-row items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                        <span>
                           <Label htmlFor='deduct-absence'>Deduct unauthorised absences</Label>
                           <span className='block text-xs font-normal text-muted-foreground'>
                              One day’s pay for each working day missed without approved leave.
                           </span>
                        </span>
                        <FormControl>
                           <Switch
                              id='deduct-absence'
                              checked={field.value}
                              onCheckedChange={field.onChange}
                           />
                        </FormControl>
                     </FormItem>
                  )}
               />

               <FormField
                  control={form.control}
                  name='dayBasis'
                  render={({ field }) => (
                     <FormItem className='gap-0'>
                        <fieldset className='flex flex-col gap-2'>
                           <legend className='mb-2 text-sm font-medium'>One day’s pay</legend>
                           <div className='grid gap-2 sm:grid-cols-2'>
                              {BASES.map((b) => (
                                 <button
                                    key={b.value}
                                    type='button'
                                    aria-pressed={field.value === b.value}
                                    onClick={() => field.onChange(b.value)}
                                    className={cn(
                                       'rounded-xl border px-4 py-3 text-left transition-colors',
                                       field.value === b.value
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
                     </FormItem>
                  )}
               />

               <fieldset className='flex flex-col gap-3'>
                  <legend className='mb-2 text-sm font-medium'>Loans and advances</legend>
                  <div className='grid gap-6 md:grid-cols-2'>
                     <FormField
                        control={form.control}
                        name='loanMaxMultiple'
                        render={({ field }) => (
                           <FormItem>
                              <Label htmlFor='loan-multiple'>Largest loan (× monthly gross)</Label>
                              <FormControl>
                                 <Input
                                    id='loan-multiple'
                                    type='number'
                                    min={0}
                                    max={24}
                                    step={0.5}
                                    {...field}
                                 />
                              </FormControl>
                              <p className='text-xs text-muted-foreground'>
                                 {loanMultiple > 0
                                    ? `Employees can borrow up to ${loanMultiple}× their monthly gross.`
                                    : '0 turns salary loans off.'}
                              </p>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='loanMaxInstallments'
                        render={({ field }) => (
                           <FormItem>
                              <Label htmlFor='loan-installments'>Most monthly instalments</Label>
                              <FormControl>
                                 <Input id='loan-installments' type='number' min={1} max={60} {...field} />
                              </FormControl>
                              <p className='text-xs text-muted-foreground'>
                                 Repaid from payroll; one instalment is at most half the gross pay.
                              </p>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='advanceMaxPercent'
                        render={({ field }) => (
                           <FormItem>
                              <Label htmlFor='advance-percent-max'>
                                 Largest salary advance (% of monthly gross)
                              </Label>
                              <FormControl>
                                 <Input id='advance-percent-max' type='number' min={0} max={100} {...field} />
                              </FormControl>
                              <p className='text-xs text-muted-foreground'>
                                 {advancePercent > 0
                                    ? `Up to ${advancePercent}% of a month’s salary early, deducted in full from that month’s pay.`
                                    : '0 turns salary advances off.'}
                              </p>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='loanInterestPercent'
                        render={({ field }) => (
                           <FormItem>
                              <Label htmlFor='loan-interest'>Yearly interest on loans (%)</Label>
                              <FormControl>
                                 <Input
                                    id='loan-interest'
                                    type='number'
                                    min={0}
                                    max={50}
                                    step={0.5}
                                    {...field}
                                 />
                              </FormControl>
                              <p className='text-xs text-muted-foreground'>
                                 {interest > 0
                                    ? `Flat ${interest}% a year on the amount borrowed, spread over the instalments. Applies to new loans only.`
                                    : '0 = interest-free. Applies to new loans only; advances never carry interest.'}
                              </p>
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                  </div>
               </fieldset>

               <p className='rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'>
                  Changes apply to drafts when they’re recalculated; finalized payrolls don’t change.
               </p>

               <div className='flex gap-2'>
                  <Button type='submit' className='rounded-full' disabled={!dirty || save.isPending}>
                     {save.isPending && <Loader2 className='animate-spin' />}
                     Save payroll rules
                  </Button>
                  {dirty && (
                     <Button
                        type='button'
                        variant='ghost'
                        className='rounded-full'
                        onClick={() => form.reset(payrollValues(initial))}
                     >
                        Discard changes
                     </Button>
                  )}
               </div>
            </form>
         </Card>
      </Form>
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
