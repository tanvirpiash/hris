'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Loader2, Plus, X } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { PersonAvatar } from '@/components/people/person-avatar';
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { DatePicker, TimePicker } from '@/components/ui/date-picker';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { timeIn } from '@/components/work/status';
import { useUrlState } from '@/hooks/use-url-state';
import { addDays, dateLabel, minutesOf } from '@/lib/calendar';
import { label, LEAVE_STATUSES } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Row = RouterOutputs['correction']['list']['rows'][number];
type View = 'mine' | 'approvals' | 'all';

const STATUS_TONE: Record<string, string> = {
   pending: 'bg-highlight/18 text-warning',
   approved: 'bg-success/12 text-success',
   rejected: 'bg-destructive/12 text-destructive',
   cancelled: 'bg-muted text-muted-foreground',
};

function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () =>
      Promise.all(
         [trpc.correction, trpc.attendance, trpc.notification].map((r) =>
            queryClient.invalidateQueries({ queryKey: r.pathKey() }),
         ),
      );
}

/** Label look of the plain `Label` (FormLabel defaults to small muted text); red on error. */
const labelClass = 'text-sm leading-none font-medium text-foreground data-[error=true]:text-destructive';

const correctionSchema = z
   .object({
      date: z.string().min(1, 'Pick the day'),
      checkIn: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick the check-in time'),
      checkOut: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick the check-out time'),
      reason: z.string().trim().min(3, 'Say what happened (a few words is enough)').max(500),
   })
   .refine((v) => !v.checkIn || !v.checkOut || minutesOf(v.checkOut) > minutesOf(v.checkIn), {
      message: 'Check-out must be after check-in.',
      path: ['checkOut'],
   });
type CorrectionValues = z.infer<typeof correctionSchema>;

/** Ask for a fix to one day. `date` pre-selects a day (e.g. from a missed check-out reminder). */
export function CorrectionSheet({
   open,
   date: initialDate,
   today,
   onOpenChange,
}: {
   open: boolean;
   date: string | null;
   today: string;
   onOpenChange: (open: boolean) => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   // Mounted fresh for each opening (see the `key` where it's used), so the form starts clean.
   const form = useForm<CorrectionValues>({
      resolver: zodResolver(correctionSchema),
      defaultValues: { date: initialDate ?? '', checkIn: '', checkOut: '', reason: '' },
   });
   const [date, checkIn, checkOut] = form.watch(['date', 'checkIn', 'checkOut']);

   // Picking a day loads that day's recorded times into the form (office hours if none).
   const wanted = open ? date : '';
   const day = useQuery({
      ...trpc.correction.day.queryOptions({ date: wanted }),
      enabled: !!wanted,
   });
   const loadedFor = useRef<string | null>(null);
   useEffect(() => {
      if (!day.data || !wanted || loadedFor.current === wanted) return;
      loadedFor.current = wanted;
      form.setValue('checkIn', day.data.checkIn ?? day.data.officeStart);
      form.setValue('checkOut', day.data.checkOut ?? day.data.officeEnd);
   }, [day.data, wanted, form]);

   const close = () => onOpenChange(false);
   const send = useMutation(
      trpc.correction.request.mutationOptions({
         onSuccess: () => {
            toast.success('Correction sent. Your manager will be notified.');
            void refresh();
            close();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   // Shown live (before submitting) as well, like before.
   const badTimes = !!checkIn && !!checkOut && minutesOf(checkOut) <= minutesOf(checkIn);
   const recorded = day.data && (day.data.checkIn || day.data.checkOut);

   return (
      <Sheet open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>Fix my attendance</SheetTitle>
               <SheetDescription>
                  Forgot to check in or out? Send the right times; your manager approves them.
               </SheetDescription>
            </SheetHeader>
            <Form {...form}>
               <form
                  id='correction-form'
                  className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
                  onSubmit={form.handleSubmit((v) => send.mutate(v))}
               >
                  <FormField
                     control={form.control}
                     name='date'
                     render={({ field, fieldState }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel className={labelClass} htmlFor='fix-date'>
                              Day
                           </FormLabel>
                           <DatePicker
                              id='fix-date'
                              min={addDays(today, -30)}
                              max={today}
                              value={field.value}
                              invalid={!!fieldState.error}
                              onBlur={field.onBlur}
                              onChange={field.onChange}
                           />
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  {date && day.data && (
                     <p className='rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground'>
                        {recorded
                           ? `Recorded: in ${day.data.checkIn ?? '—'}, out ${day.data.checkOut ?? '— (no check-out)'}.`
                           : 'Nothing was recorded that day.'}
                     </p>
                  )}
                  <div className='grid grid-cols-2 gap-4'>
                     <FormField
                        control={form.control}
                        name='checkIn'
                        render={({ field, fieldState }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel className={labelClass} htmlFor='fix-in'>
                                 Checked in at
                              </FormLabel>
                              <TimePicker
                                 id='fix-in'
                                 aria-label='Checked in at'
                                 value={field.value}
                                 invalid={!!fieldState.error}
                                 onChange={field.onChange}
                              />
                              <FormMessage />
                           </FormItem>
                        )}
                     />
                     <FormField
                        control={form.control}
                        name='checkOut'
                        render={({ field, fieldState }) => (
                           <FormItem className='gap-1.5'>
                              <FormLabel className={labelClass} htmlFor='fix-out'>
                                 Checked out at
                              </FormLabel>
                              <TimePicker
                                 id='fix-out'
                                 aria-label='Checked out at'
                                 value={field.value}
                                 invalid={!!fieldState.error || badTimes}
                                 onChange={field.onChange}
                              />
                              {/* The schema's message after submit; the same hint live before that. */}
                              {fieldState.error ? (
                                 <FormMessage />
                              ) : (
                                 badTimes && (
                                    <p className='text-sm text-destructive'>
                                       Check-out must be after check-in.
                                    </p>
                                 )
                              )}
                           </FormItem>
                        )}
                     />
                  </div>
                  <FormField
                     control={form.control}
                     name='reason'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel className={labelClass} htmlFor='fix-reason'>
                              What happened?
                           </FormLabel>
                           <FormControl>
                              <Textarea
                                 id='fix-reason'
                                 rows={3}
                                 placeholder='e.g. Forgot to check out after the client meeting'
                                 {...field}
                              />
                           </FormControl>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </form>
            </Form>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={close}>
                  Cancel
               </Button>
               <Button type='submit' form='correction-form' disabled={send.isPending || badTimes}>
                  {send.isPending && <Loader2 className='animate-spin' />}
                  Send for approval
               </Button>
            </SheetFooter>
         </SheetContent>
      </Sheet>
   );
}

const decideSchema = z.object({ note: z.string().trim().max(500) });
type DecideValues = z.infer<typeof decideSchema>;

function DecideDialog({
   row,
   decision,
   timezone,
   onClose,
}: {
   row: Row | null;
   decision: 'approved' | 'rejected';
   timezone: string;
   onClose: () => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const form = useForm<DecideValues>({ resolver: zodResolver(decideSchema), defaultValues: { note: '' } });
   const decide = useMutation(
      trpc.correction.decide.mutationOptions({
         onSuccess: () => {
            toast.success(decision === 'approved' ? 'Attendance updated' : 'Request rejected');
            void refresh();
            form.reset({ note: '' });
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Dialog open={!!row} onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>
                  {decision === 'approved' ? 'Approve' : 'Reject'} {row?.name}’s fix?
               </DialogTitle>
               <DialogDescription>
                  {row &&
                     `${dateLabel(row.date)}: ${timeIn(row.checkIn, timezone)} – ${timeIn(row.checkOut, timezone)}. “${row.reason}”`}
               </DialogDescription>
            </DialogHeader>
            {decision === 'approved' && (
               <p className='text-sm text-muted-foreground'>
                  Their attendance for that day will be set to these times.
               </p>
            )}
            <Form {...form}>
               <form
                  id='decide-correction'
                  onSubmit={form.handleSubmit(
                     (v) => row && decide.mutate({ id: row.id, decision, note: v.note || undefined }),
                  )}
               >
                  <FormField
                     control={form.control}
                     name='note'
                     render={({ field }) => (
                        <FormItem className='gap-1.5'>
                           <FormLabel className={labelClass} htmlFor='fix-note'>
                              Note {decision === 'rejected' ? '(recommended)' : '(optional)'}
                           </FormLabel>
                           <FormControl>
                              <Textarea id='fix-note' rows={3} {...field} />
                           </FormControl>
                           <FormMessage />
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
                  form='decide-correction'
                  variant={decision === 'rejected' ? 'destructive' : 'default'}
                  disabled={decide.isPending}
               >
                  {decision === 'approved' ? 'Approve' : 'Reject'}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

function CorrectionList({ view }: { view: View }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [page, setPage] = useState(1);
   const [deciding, setDeciding] = useState<{ row: Row; decision: 'approved' | 'rejected' } | null>(null);
   const list = useQuery(
      trpc.correction.list.queryOptions(
         { scope: view, page, pageSize: 15 },
         { placeholderData: keepPreviousData },
      ),
   );
   const cancel = useMutation(
      trpc.correction.cancel.mutationOptions({
         onSuccess: () => {
            toast.success('Request cancelled');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const tz = list.data?.timezone ?? 'Asia/Dhaka';
   const total = list.data?.total ?? 0;
   const pages = Math.max(1, Math.ceil(total / 15));

   if (list.data && total === 0) {
      return (
         <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
            <EmptyHeader>
               <EmptyTitle>
                  {view === 'approvals' ? 'Nothing waiting for you' : 'No corrections yet'}
               </EmptyTitle>
               <EmptyDescription>
                  {view === 'approvals'
                     ? 'When someone in your team asks to fix a day, it shows up here.'
                     : 'Forgot to check in or out? Use “Fix a day” to send the right times.'}
               </EmptyDescription>
            </EmptyHeader>
         </Empty>
      );
   }

   return (
      <div className='flex flex-col gap-4'>
         <Card
            className={cn(
               'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
               list.isFetching && 'opacity-70',
            )}
         >
            <Table>
               <TableHeader className='bg-muted/60'>
                  <TableRow className='hover:bg-transparent'>
                     {[view !== 'mine' && 'Employee', 'Day', 'Recorded', 'Asked for', 'Reason', 'Status', '']
                        .filter((h) => h !== false)
                        .map((h, i) => (
                           <TableHead
                              key={`${h}-${i}`}
                              className='h-10 text-xs font-semibold text-muted-foreground'
                           >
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
                  {list.data?.rows.map((r) => (
                     <TableRow key={r.id}>
                        {view !== 'mine' && (
                           <TableCell className='py-2.5'>
                              <span className='flex items-center gap-3'>
                                 <PersonAvatar name={r.name} photoUrl={r.photoUrl} className='size-9' />
                                 <span>
                                    <span className='block font-semibold'>{r.name}</span>
                                    <span className='block text-xs text-muted-foreground'>
                                       {r.designation}
                                    </span>
                                 </span>
                              </span>
                           </TableCell>
                        )}
                        <TableCell className='text-sm whitespace-nowrap'>{dateLabel(r.date)}</TableCell>
                        <TableCell className='text-sm whitespace-nowrap text-muted-foreground tabular-nums'>
                           {r.status === 'approved'
                              ? '—'
                              : r.recordedIn
                                ? `${timeIn(r.recordedIn, tz)} – ${timeIn(r.recordedOut, tz)}`
                                : 'Nothing'}
                        </TableCell>
                        <TableCell className='text-sm font-medium whitespace-nowrap tabular-nums'>
                           <span className='inline-flex items-center gap-1.5'>
                              <ArrowRight className='size-3.5 text-muted-foreground' />
                              {timeIn(r.checkIn, tz)} – {timeIn(r.checkOut, tz)}
                           </span>
                        </TableCell>
                        <TableCell className='max-w-56 text-sm'>
                           <span className='line-clamp-2'>{r.reason}</span>
                           {r.decisionNote && (
                              <span className='mt-0.5 line-clamp-1 text-xs text-muted-foreground'>
                                 “{r.decisionNote}”
                              </span>
                           )}
                        </TableCell>
                        <TableCell>
                           <Badge className={cn('rounded-full border-0', STATUS_TONE[r.status])}>
                              {label(LEAVE_STATUSES, r.status)}
                           </Badge>
                           {r.decidedBy && r.status !== 'pending' && (
                              <span className='mt-0.5 block text-xs text-muted-foreground'>
                                 by {r.decidedBy}
                              </span>
                           )}
                        </TableCell>
                        <TableCell className='text-right whitespace-nowrap'>
                           {view === 'mine' && r.status === 'pending' && (
                              <Button
                                 variant='ghost'
                                 size='sm'
                                 className='rounded-full text-destructive'
                                 onClick={() => cancel.mutate({ id: r.id })}
                              >
                                 Cancel
                              </Button>
                           )}
                           {view !== 'mine' && r.status === 'pending' && (
                              <span className='inline-flex gap-1.5'>
                                 <Button
                                    size='sm'
                                    className='rounded-full'
                                    onClick={() => setDeciding({ row: r, decision: 'approved' })}
                                 >
                                    <Check />
                                    Approve
                                 </Button>
                                 <Button
                                    size='sm'
                                    variant='outline'
                                    className='rounded-full'
                                    onClick={() => setDeciding({ row: r, decision: 'rejected' })}
                                 >
                                    <X />
                                    Reject
                                 </Button>
                              </span>
                           )}
                        </TableCell>
                     </TableRow>
                  ))}
               </TableBody>
            </Table>
         </Card>
         {total > 15 && (
            <div className='flex items-center justify-between text-sm text-muted-foreground'>
               <span>
                  {total} requests · page {page} of {pages}
               </span>
               <span className='flex gap-2'>
                  <Button
                     variant='outline'
                     size='icon'
                     className='rounded-full'
                     disabled={page <= 1}
                     onClick={() => setPage(page - 1)}
                     aria-label='Previous page'
                  >
                     <ChevronLeft />
                  </Button>
                  <Button
                     variant='outline'
                     size='icon'
                     className='rounded-full'
                     disabled={page >= pages}
                     onClick={() => setPage(page + 1)}
                     aria-label='Next page'
                  >
                     <ChevronRight />
                  </Button>
               </span>
            </div>
         )}
         <DecideDialog
            row={deciding?.row ?? null}
            decision={deciding?.decision ?? 'approved'}
            timezone={tz}
            onClose={() => setDeciding(null)}
         />
      </div>
   );
}

/** The Corrections tab: own requests, approvals for managers / HR, and everyone's for HR. */
export function Corrections({
   today,
   hasProfile,
   canApprove,
   isHr,
}: {
   today: string;
   hasProfile: boolean;
   canApprove: boolean;
   isHr: boolean;
}) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const pending = useQuery({ ...trpc.correction.pendingCount.queryOptions(), enabled: canApprove });
   const fix = params.get('fix');
   const requested = params.get('view');
   const view: View =
      requested === 'approvals' && canApprove
         ? 'approvals'
         : requested === 'all' && isHr
           ? 'all'
           : hasProfile
             ? 'mine'
             : 'approvals';

   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <Tabs value={view} onValueChange={(v) => setParams({ view: v === 'mine' ? null : String(v) })}>
               <TabsList>
                  {hasProfile && <TabsTrigger value='mine'>My requests</TabsTrigger>}
                  {canApprove && (
                     <TabsTrigger value='approvals'>
                        Approvals
                        {(pending.data ?? 0) > 0 && (
                           <span className='ml-1 rounded-full bg-brand-accent px-1.5 text-xs font-bold text-white'>
                              {pending.data}
                           </span>
                        )}
                     </TabsTrigger>
                  )}
                  {isHr && <TabsTrigger value='all'>All</TabsTrigger>}
               </TabsList>
            </Tabs>
            {hasProfile && (
               <Button className='rounded-full' onClick={() => setParams({ fix: today })}>
                  <Plus />
                  Fix a day
               </Button>
            )}
         </div>
         <CorrectionList key={view} view={view} />
         {hasProfile && (
            <CorrectionSheet
               key={fix ?? 'closed'}
               open={fix !== null}
               date={fix}
               today={today}
               onOpenChange={(o) => !o && setParams({ fix: null })}
            />
         )}
      </div>
   );
}
