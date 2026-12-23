'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PersonAvatar } from '@/components/people/person-avatar';
import { formatDate } from '@/components/profile/value';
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
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { OverlapList, TeamLeaveCalendar } from '@/components/work/team-calendar';
import { useUrlState } from '@/hooks/use-url-state';
import { DEPARTMENTS, label, LEAVE_STATUSES } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Req = RouterOutputs['leave']['list']['rows'][number];
type Scope = 'mine' | 'approvals' | 'all';
type Tab = Scope | 'calendar';

const STATUS_TONE: Record<string, string> = {
   pending: 'bg-highlight/18 text-warning',
   approved: 'bg-success/12 text-success',
   rejected: 'bg-destructive/12 text-destructive',
   cancelled: 'bg-muted text-muted-foreground',
};

const dayText = (n: number) => `${n % 1 ? n.toFixed(1) : n} day${n === 1 ? '' : 's'}`;
const range = (r: { startDate: string; endDate: string; halfDay: boolean }) =>
   r.startDate === r.endDate
      ? `${formatDate(r.startDate)}${r.halfDay ? ' (half day)' : ''}`
      : `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`;

function useRefresh() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   return () =>
      Promise.all([
         queryClient.invalidateQueries({ queryKey: trpc.leave.pathKey() }),
         queryClient.invalidateQueries({ queryKey: trpc.attendance.pathKey() }),
      ]);
}

function Balances() {
   const trpc = useTRPC();
   const { data } = useQuery(trpc.leave.balances.queryOptions({}));
   if (!data) return <Skeleton className='h-32 rounded-2xl' />;
   return (
      <div className='grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5'>
         {data.balances.map((b) => {
            const pct = b.allowance ? Math.min(100, ((b.used + b.pending) / b.allowance) * 100) : 0;
            return (
               <Card key={b.id} className='gap-2 rounded-2xl px-4 py-4 shadow-soft ring-border'>
                  <p className='flex items-center gap-2 text-sm font-semibold'>
                     <span className='size-2.5 rounded-full' style={{ background: b.color }} />
                     {b.name}
                  </p>
                  <p className='text-3xl font-extrabold tabular-nums'>
                     {b.remaining ?? '∞'}
                     {b.allowance !== null && (
                        <span className='text-sm font-medium text-muted-foreground'>
                           {' '}
                           / {b.allowance} left
                        </span>
                     )}
                  </p>
                  {b.allowance !== null && (
                     <div className='h-1.5 overflow-hidden rounded-full bg-muted'>
                        <div
                           className='h-full rounded-full'
                           style={{ width: `${pct}%`, background: b.color }}
                        />
                     </div>
                  )}
                  <p className='text-xs text-muted-foreground'>
                     {dayText(b.used)} taken{b.pending > 0 && ` · ${dayText(b.pending)} pending`}
                     {!b.paid && ' · unpaid'}
                  </p>
               </Card>
            );
         })}
      </div>
   );
}

function ApplySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const types = useQuery(trpc.leave.balances.queryOptions({}));
   const [form, setForm] = useState({
      leaveTypeId: '',
      startDate: '',
      endDate: '',
      halfDay: false,
      reason: '',
   });
   const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
   const preview = useQuery(
      trpc.leave.preview.queryOptions(
         {
            leaveTypeId: form.leaveTypeId ? Number(form.leaveTypeId) : undefined,
            startDate: form.startDate || undefined,
            endDate: form.endDate || undefined,
            halfDay: form.halfDay,
         },
         { enabled: open && !!form.startDate && !!form.endDate, placeholderData: keepPreviousData },
      ),
   );
   const overlaps = useQuery(
      trpc.leave.overlaps.queryOptions(
         { from: form.startDate, to: form.endDate },
         {
            enabled: open && !!form.startDate && !!form.endDate && form.endDate >= form.startDate,
            placeholderData: keepPreviousData,
         },
      ),
   );
   const apply = useMutation(
      trpc.leave.request.mutationOptions({
         onSuccess: (r) => {
            toast.success(`Leave requested (${dayText(r.days)}). Your manager will be notified.`);
            void refresh();
            onOpenChange(false);
            setForm({ leaveTypeId: '', startDate: '', endDate: '', halfDay: false, reason: '' });
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const single = form.startDate && form.startDate === form.endDate;
   const p = preview.data;
   const over = p && p.remaining !== null && p.days > p.remaining;
   const items = (types.data?.balances ?? []).map((b) => ({ value: String(b.id), label: b.name }));

   return (
      <Sheet open={open} onOpenChange={onOpenChange}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>Apply for leave</SheetTitle>
               <SheetDescription>Weekends and holidays aren’t counted.</SheetDescription>
            </SheetHeader>
            <form
               id='apply-leave'
               className='flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-6'
               onSubmit={(e) => {
                  e.preventDefault();
                  if (!form.leaveTypeId || !form.startDate || !form.endDate) {
                     toast.error('Choose a leave type and the dates.');
                     return;
                  }
                  apply.mutate({
                     ...form,
                     leaveTypeId: Number(form.leaveTypeId),
                     halfDay: !!single && form.halfDay,
                  });
               }}
            >
               <div className='flex flex-col gap-1.5'>
                  <Label>Leave type</Label>
                  <Select
                     value={form.leaveTypeId}
                     items={items}
                     onValueChange={(v) => set({ leaveTypeId: v })}
                  >
                     <SelectTrigger className='w-full'>
                        <SelectValue placeholder='Choose…' />
                     </SelectTrigger>
                     <SelectContent>
                        {(types.data?.balances ?? []).map((b) => (
                           <SelectItem key={b.id} value={String(b.id)}>
                              {b.name}
                              <span className='ml-1 text-muted-foreground'>
                                 · {b.remaining === null ? 'no limit' : `${b.remaining} left`}
                              </span>
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
               </div>
               <div className='grid grid-cols-2 gap-4'>
                  <div className='flex flex-col gap-1.5'>
                     <Label htmlFor='leave-start'>From</Label>
                     <Input
                        id='leave-start'
                        type='date'
                        value={form.startDate}
                        onChange={(e) =>
                           set({
                              startDate: e.target.value,
                              endDate:
                                 form.endDate && form.endDate >= e.target.value
                                    ? form.endDate
                                    : e.target.value,
                           })
                        }
                     />
                  </div>
                  <div className='flex flex-col gap-1.5'>
                     <Label htmlFor='leave-end'>To</Label>
                     <Input
                        id='leave-end'
                        type='date'
                        min={form.startDate}
                        value={form.endDate}
                        onChange={(e) => set({ endDate: e.target.value })}
                     />
                  </div>
               </div>
               {single && (
                  <div className='flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                     <Label htmlFor='leave-half-day'>Half day</Label>
                     <Switch
                        id='leave-half-day'
                        checked={form.halfDay}
                        onCheckedChange={(v) => set({ halfDay: v })}
                     />
                  </div>
               )}
               {p && form.startDate && form.endDate && (
                  <div
                     className={cn(
                        'rounded-xl px-4 py-3 text-sm',
                        over ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground',
                     )}
                  >
                     <p className='font-semibold'>
                        {p.days === 0
                           ? 'Those dates are all weekends or holidays.'
                           : `${dayText(p.days)} of leave`}
                     </p>
                     {p.remaining !== null && p.days > 0 && (
                        <p>
                           {over
                              ? `Only ${p.remaining} left this year.`
                              : `${p.remaining - p.days} left after this.`}
                        </p>
                     )}
                     {(p.holidays ?? []).length > 0 && (
                        <p className='mt-1 text-xs opacity-80'>
                           Includes {(p.holidays ?? []).map((h) => h.name).join(', ')} (not counted).
                        </p>
                     )}
                  </div>
               )}
               {form.startDate && form.endDate && <OverlapList items={overlaps.data ?? []} />}
               <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='leave-reason'>Reason</Label>
                  <Textarea
                     id='leave-reason'
                     rows={3}
                     value={form.reason}
                     onChange={(e) => set({ reason: e.target.value })}
                     placeholder='A few words for your manager'
                  />
               </div>
            </form>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button variant='outline' onClick={() => onOpenChange(false)}>
                  Cancel
               </Button>
               <Button type='submit' form='apply-leave' disabled={apply.isPending || !!over}>
                  {apply.isPending && <Loader2 className='animate-spin' />}
                  Send request
               </Button>
            </SheetFooter>
         </SheetContent>
      </Sheet>
   );
}

function DecideDialog({
   req,
   decision,
   onClose,
}: {
   req: Req | null;
   decision: 'approved' | 'rejected';
   onClose: () => void;
}) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [note, setNote] = useState('');
   const overlaps = useQuery(
      trpc.leave.overlaps.queryOptions(
         { employeeId: req?.employeeId, from: req?.startDate ?? '', to: req?.endDate ?? '' },
         { enabled: !!req },
      ),
   );
   const decide = useMutation(
      trpc.leave.decide.mutationOptions({
         onSuccess: () => {
            toast.success(decision === 'approved' ? 'Leave approved' : 'Leave rejected');
            void refresh();
            setNote('');
            onClose();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   return (
      <Dialog open={!!req} onOpenChange={(o) => !o && onClose()}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>
                  {decision === 'approved' ? 'Approve' : 'Reject'} {req?.name}’s leave?
               </DialogTitle>
               <DialogDescription>
                  {req && `${req.type.name}, ${range(req)} (${dayText(req.days)}). “${req.reason}”`}
               </DialogDescription>
            </DialogHeader>
            {req && <OverlapList items={overlaps.data ?? []} />}
            <div className='flex flex-col gap-1.5'>
               <Label htmlFor='decision-note'>
                  Note {decision === 'rejected' ? '(recommended)' : '(optional)'}
               </Label>
               <Textarea
                  id='decision-note'
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={decision === 'rejected' ? 'Let them know why' : 'Enjoy!'}
               />
            </div>
            <DialogFooter>
               <Button variant='outline' onClick={onClose}>
                  Back
               </Button>
               <Button
                  variant={decision === 'rejected' ? 'destructive' : 'default'}
                  disabled={decide.isPending}
                  onClick={() => req && decide.mutate({ id: req.id, decision, note: note || undefined })}
               >
                  {decision === 'approved' ? 'Approve' : 'Reject'}
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}

function Requests({ scope }: { scope: Scope }) {
   const trpc = useTRPC();
   const refresh = useRefresh();
   const [params, setParams] = useUrlState();
   const [deciding, setDeciding] = useState<{ req: Req; decision: 'approved' | 'rejected' } | null>(null);
   const page = Math.max(1, Number(params.get('page')) || 1);
   const status =
      scope === 'approvals' ? undefined : ((params.get('status') ?? undefined) as Req['status'] | undefined);
   const department =
      scope === 'all'
         ? ((params.get('department') ?? undefined) as Req['department'] | undefined)
         : undefined;
   const month = scope === 'all' ? (params.get('month') ?? '') : '';
   const monthRange = month
      ? {
           from: `${month}-01`,
           to: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0))
              .toISOString()
              .slice(0, 10),
        }
      : {};
   const list = useQuery(
      trpc.leave.list.queryOptions(
         { scope, status, department, page, pageSize: 15, ...monthRange },
         { placeholderData: keepPreviousData },
      ),
   );
   const cancel = useMutation(
      trpc.leave.cancel.mutationOptions({
         onSuccess: () => {
            toast.success('Request cancelled');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const total = list.data?.total ?? 0;
   const pages = Math.max(1, Math.ceil(total / 15));

   return (
      <div className='flex flex-col gap-4'>
         {scope !== 'approvals' && (
            <div className='flex flex-wrap gap-2'>
               <Select
                  value={status ?? 'all'}
                  items={[
                     { value: 'all', label: 'Any status' },
                     ...LEAVE_STATUSES.map(([v, l]) => ({ value: v, label: l })),
                  ]}
                  onValueChange={(v) => setParams({ status: v === 'all' ? null : v, page: null })}
               >
                  <SelectTrigger className='h-10 w-40 rounded-full bg-card'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value='all'>Any status</SelectItem>
                     {LEAVE_STATUSES.map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                           {l}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
               {scope === 'all' && (
                  <>
                     <Select
                        value={department ?? 'all'}
                        items={[
                           { value: 'all', label: 'All departments' },
                           ...DEPARTMENTS.map(([v, l]) => ({ value: v, label: l })),
                        ]}
                        onValueChange={(v) => setParams({ department: v === 'all' ? null : v, page: null })}
                     >
                        <SelectTrigger className='h-10 w-48 rounded-full bg-card'>
                           <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                           <SelectItem value='all'>All departments</SelectItem>
                           {DEPARTMENTS.map(([v, l]) => (
                              <SelectItem key={v} value={v}>
                                 {l}
                              </SelectItem>
                           ))}
                        </SelectContent>
                     </Select>
                     <Input
                        type='month'
                        value={month}
                        onChange={(e) => setParams({ month: e.target.value || null, page: null })}
                        className='h-10 w-44 rounded-full bg-card'
                        aria-label='Month'
                     />
                  </>
               )}
            </div>
         )}

         {list.data && total === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>
                     {scope === 'approvals' ? 'Nothing waiting for you' : 'No leave requests'}
                  </EmptyTitle>
                  <EmptyDescription>
                     {scope === 'approvals'
                        ? 'New requests from your team will show up here.'
                        : 'Requests you send will show up here.'}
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
                        {[scope !== 'mine' && 'Employee', 'Type', 'Dates', 'Days', 'Reason', 'Status', '']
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
                        Array.from({ length: 5 }, (_, i) => (
                           <TableRow key={i}>
                              <TableCell colSpan={7}>
                                 <Skeleton className='h-6' />
                              </TableCell>
                           </TableRow>
                        ))}
                     {list.data?.rows.map((r) => (
                        <TableRow key={r.id}>
                           {scope !== 'mine' && (
                              <TableCell className='py-2.5'>
                                 <span className='flex items-center gap-3'>
                                    <PersonAvatar name={r.name} photoUrl={r.photoUrl} className='size-9' />
                                    <span>
                                       <span className='block font-semibold'>{r.name}</span>
                                       <span className='block text-xs text-muted-foreground'>
                                          {label(DEPARTMENTS, r.department)}
                                       </span>
                                    </span>
                                 </span>
                              </TableCell>
                           )}
                           <TableCell className='text-sm whitespace-nowrap'>
                              <span className='inline-flex items-center gap-2'>
                                 <span
                                    className='size-2.5 rounded-full'
                                    style={{ background: r.type.color }}
                                 />
                                 {r.type.name}
                              </span>
                           </TableCell>
                           <TableCell className='text-sm whitespace-nowrap'>{range(r)}</TableCell>
                           <TableCell className='text-sm tabular-nums'>{r.days}</TableCell>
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
                              {scope === 'mine' && r.status === 'pending' && (
                                 <Button
                                    variant='ghost'
                                    size='sm'
                                    className='rounded-full text-destructive'
                                    onClick={() => cancel.mutate({ id: r.id })}
                                 >
                                    Cancel
                                 </Button>
                              )}
                              {scope !== 'mine' &&
                                 (r.status === 'pending' || scope === 'all') &&
                                 r.status !== 'cancelled' && (
                                    <span className='inline-flex gap-1.5'>
                                       {r.status !== 'approved' && (
                                          <Button
                                             size='sm'
                                             className='rounded-full'
                                             onClick={() => setDeciding({ req: r, decision: 'approved' })}
                                          >
                                             <Check />
                                             Approve
                                          </Button>
                                       )}
                                       {r.status !== 'rejected' && (
                                          <Button
                                             size='sm'
                                             variant='outline'
                                             className='rounded-full'
                                             onClick={() => setDeciding({ req: r, decision: 'rejected' })}
                                          >
                                             <X />
                                             Reject
                                          </Button>
                                       )}
                                    </span>
                                 )}
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </Card>
         )}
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
                     onClick={() => setParams({ page: String(page - 1) })}
                     aria-label='Previous page'
                  >
                     <ChevronLeft />
                  </Button>
                  <Button
                     variant='outline'
                     size='icon'
                     className='rounded-full'
                     disabled={page >= pages}
                     onClick={() => setParams({ page: String(page + 1) })}
                     aria-label='Next page'
                  >
                     <ChevronRight />
                  </Button>
               </span>
            </div>
         )}
         <DecideDialog
            req={deciding?.req ?? null}
            decision={deciding?.decision ?? 'approved'}
            onClose={() => setDeciding(null)}
         />
      </div>
   );
}

const shiftMonth = (month: string, by: number) => {
   const [y, m] = month.split('-').map(Number) as [number, number];
   return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
const monthName = (month: string) =>
   new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });

/** Who is off this month: the viewer's team, or the company (by department) for HR. */
function TeamCalendar({ isHr, today }: { isHr: boolean; today: string }) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const thisMonth = today.slice(0, 7);
   const month = params.get('month') ?? thisMonth;
   const department = isHr
      ? ((params.get('department') ?? undefined) as Req['department'] | undefined)
      : undefined;
   const cal = useQuery(
      trpc.leave.calendar.queryOptions({ month, department }, { placeholderData: keepPreviousData }),
   );
   return (
      <div className='flex flex-col gap-4'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex items-center gap-2'>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => setParams({ month: shiftMonth(month, -1) })}
                  aria-label='Previous month'
               >
                  <ChevronLeft />
               </Button>
               <h2 className='min-w-44 text-center text-lg font-bold'>{monthName(month)}</h2>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => setParams({ month: shiftMonth(month, 1) })}
                  aria-label='Next month'
               >
                  <ChevronRight />
               </Button>
               {month !== thisMonth && (
                  <Button variant='ghost' className='rounded-full' onClick={() => setParams({ month: null })}>
                     This month
                  </Button>
               )}
            </div>
            {isHr && (
               <Select
                  value={department ?? 'all'}
                  items={[
                     { value: 'all', label: 'All departments' },
                     ...DEPARTMENTS.map(([v, l]) => ({ value: v, label: l })),
                  ]}
                  onValueChange={(v) => setParams({ department: v === 'all' ? null : v })}
               >
                  <SelectTrigger className='h-10 w-48 rounded-full bg-card'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     <SelectItem value='all'>All departments</SelectItem>
                     {DEPARTMENTS.map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                           {l}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            )}
         </div>
         {!cal.data ? (
            <Skeleton className='h-72 rounded-2xl' />
         ) : cal.data.people.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>Nobody is off in {monthName(month)}</EmptyTitle>
                  <EmptyDescription>
                     {cal.data.scope === 'team'
                        ? 'Approved and pending leave of your team shows up here.'
                        : 'Approved and pending leave shows up here.'}
                  </EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <Card
               className={cn(
                  'gap-0 rounded-2xl p-4 shadow-soft ring-border transition-opacity',
                  cal.isFetching && 'opacity-70',
               )}
            >
               <TeamLeaveCalendar data={cal.data} />
            </Card>
         )}
      </div>
   );
}

export function LeaveView({
   canApprove,
   isHr,
   hasProfile,
   today,
}: {
   canApprove: boolean;
   isHr: boolean;
   hasProfile: boolean;
   /** Company-local date (YYYY-MM-DD). */
   today: string;
}) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const [applying, setApplying] = useState(false);
   const pending = useQuery({ ...trpc.leave.pendingCount.queryOptions(), enabled: canApprove });
   const requested = params.get('tab') as Tab | null;
   const tab: Tab =
      requested === 'approvals' && canApprove
         ? 'approvals'
         : requested === 'all' && isHr
           ? 'all'
           : requested === 'calendar' && (hasProfile || isHr)
             ? 'calendar'
             : hasProfile
               ? 'mine'
               : canApprove
                 ? 'approvals'
                 : 'mine';

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>Time off</p>
               <h1 className='text-3xl font-extrabold'>Leave</h1>
               <p className='text-muted-foreground'>Balances, requests and approvals.</p>
            </div>
            {hasProfile && (
               <Button className='rounded-full' onClick={() => setApplying(true)}>
                  <Plus />
                  Apply for leave
               </Button>
            )}
         </div>
         {hasProfile && <Balances />}
         <Tabs
            value={tab}
            onValueChange={(v) =>
               setParams({
                  tab: v === 'mine' ? null : String(v),
                  page: null,
                  status: null,
                  month: null,
                  department: null,
               })
            }
         >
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
               {isHr && <TabsTrigger value='all'>All leave</TabsTrigger>}
               {(hasProfile || isHr) && <TabsTrigger value='calendar'>Team calendar</TabsTrigger>}
            </TabsList>
         </Tabs>
         {tab === 'calendar' ? (
            <TeamCalendar isHr={isHr} today={today} />
         ) : (
            <Requests key={tab} scope={tab} />
         )}
         <ApplySheet open={applying} onOpenChange={setApplying} />
      </div>
   );
}
