'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Users, Wrench } from 'lucide-react';
import Link from 'next/link';
import { PersonAvatar } from '@/components/people/person-avatar';
import { Panel } from '@/components/profile/info-card';
import { formatDate } from '@/components/profile/value';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MonthCalendar, StatusLegend } from '@/components/work/month-calendar';
import { hoursText, STATUS, timeIn } from '@/components/work/status';
import { TodayCard } from '@/components/work/today-card';
import { Corrections } from './corrections';
import { useUrlState } from '@/hooks/use-url-state';
import { addDays, type DayStatus } from '@/lib/calendar';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/react';

const shiftMonth = (month: string, by: number) => {
   const [y, m] = month.split('-').map(Number) as [number, number];
   const d = new Date(Date.UTC(y, m - 1 + by, 1));
   return d.toISOString().slice(0, 7);
};
const monthName = (month: string) =>
   new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });

function Summary({ items }: { items: { label: string; value: string | number; tone?: string }[] }) {
   return (
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6'>
         {items.map((i) => (
            <Card key={i.label} className='gap-0 rounded-2xl px-4 py-3 shadow-soft ring-border'>
               <p className={cn('text-2xl font-extrabold tabular-nums', i.tone)}>{i.value}</p>
               <p className='text-xs text-muted-foreground'>{i.label}</p>
            </Card>
         ))}
      </div>
   );
}

/** One employee's month (their own, or a team member's for managers / HR). */
function MonthView({
   employeeId,
   month,
   today,
   onMonth,
}: {
   employeeId: number;
   month: string;
   today: string;
   onMonth: (m: string) => void;
}) {
   const trpc = useTRPC();
   const data = useQuery(
      trpc.attendance.month.queryOptions({ employeeId, month }, { placeholderData: keepPreviousData }),
   );
   const s = data.data?.summary;
   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex items-center gap-2'>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => onMonth(shiftMonth(month, -1))}
                  aria-label='Previous month'
               >
                  <ChevronLeft />
               </Button>
               <h2 className='min-w-44 text-center text-lg font-bold'>{monthName(month)}</h2>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => onMonth(shiftMonth(month, 1))}
                  disabled={month >= today.slice(0, 7)}
                  aria-label='Next month'
               >
                  <ChevronRight />
               </Button>
            </div>
            <StatusLegend />
         </div>
         <Summary
            items={[
               { label: 'Days present', value: s?.present ?? '–', tone: 'text-success' },
               { label: 'Late arrivals', value: s?.late ?? '–', tone: 'text-warning' },
               { label: 'Absent', value: s?.absent ?? '–', tone: 'text-destructive' },
               { label: 'On leave', value: s?.leave ?? '–', tone: 'text-primary' },
               { label: 'Holidays', value: s?.holidays ?? '–', tone: 'text-brand-accent' },
               { label: 'Average day', value: s ? hoursText(s.avgHours) : '–' },
            ]}
         />
         <Card
            className={cn(
               'rounded-2xl p-4 shadow-soft ring-border transition-opacity',
               data.isFetching && 'opacity-70',
            )}
         >
            {data.data ? (
               <MonthCalendar days={data.data.days} timezone={data.data.rules.timezone} today={today} />
            ) : (
               <Skeleton className='h-96' />
            )}
         </Card>
      </div>
   );
}

const STATUS_FILTER: { value: string; label: string }[] = [
   { value: 'all', label: 'Everyone' },
   { value: 'in', label: 'In (present or late)' },
   { value: 'late', label: 'Late' },
   { value: 'today', label: 'Not in yet' },
   { value: 'absent', label: 'Absent' },
   { value: 'leave', label: 'On leave' },
];

/** Who is in on a day: the team for managers, the whole company for HR. */
function DailyView({
   date,
   today,
   onDate,
   onOpen,
}: {
   date: string;
   today: string;
   onDate: (d: string) => void;
   onOpen: (id: number) => void;
}) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const department = params.get('department') ?? undefined;
   const status = params.get('status') ?? 'all';
   const data = useQuery(
      trpc.attendance.daily.queryOptions(
         { date, department: department as (typeof DEPARTMENTS)[number][0] | undefined },
         { placeholderData: keepPreviousData },
      ),
   );
   const d = data.data;
   const rows = (d?.rows ?? []).filter((r) =>
      status === 'all'
         ? true
         : status === 'in'
           ? r.status === 'present' || r.status === 'late'
           : r.status === status,
   );
   const tz = d?.rules.timezone ?? 'Asia/Dhaka';

   return (
      <div className='flex flex-col gap-5'>
         <div className='flex flex-wrap items-center gap-3'>
            <div className='flex items-center gap-2'>
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => onDate(addDays(date, -1))}
                  aria-label='Previous day'
               >
                  <ChevronLeft />
               </Button>
               <Input
                  type='date'
                  value={date}
                  max={today}
                  onChange={(e) => e.target.value && onDate(e.target.value)}
                  className='h-10 w-44 rounded-full bg-card'
               />
               <Button
                  variant='outline'
                  size='icon'
                  className='rounded-full'
                  onClick={() => onDate(addDays(date, 1))}
                  disabled={date >= today}
                  aria-label='Next day'
               >
                  <ChevronRight />
               </Button>
               {date !== today && (
                  <Button variant='ghost' className='rounded-full' onClick={() => onDate(today)}>
                     Today
                  </Button>
               )}
            </div>
            <div className='ml-auto flex flex-wrap gap-2'>
               {d?.scope === 'company' && (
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
               <Select
                  value={status}
                  items={STATUS_FILTER}
                  onValueChange={(v) => setParams({ status: v === 'all' ? null : v })}
               >
                  <SelectTrigger className='h-10 w-48 rounded-full bg-card'>
                     <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                     {STATUS_FILTER.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                           {s.label}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </div>
         </div>

         {d?.holidayName && (
            <p className='rounded-2xl bg-brand-accent/10 px-4 py-3 text-sm font-medium text-brand-accent'>
               {formatDate(date)} is a holiday: {d.holidayName}
            </p>
         )}
         <Summary
            items={[
               { label: d?.scope === 'company' ? 'People' : 'In your team', value: d?.summary.total ?? '–' },
               { label: 'On time', value: d?.summary.present ?? '–', tone: 'text-success' },
               { label: 'Late', value: d?.summary.late ?? '–', tone: 'text-warning' },
               {
                  label: date === today ? 'Not in yet' : 'Absent',
                  value: d ? (date === today ? d.summary.notIn : d.summary.absent) : '–',
                  tone: 'text-destructive',
               },
               { label: 'On leave', value: d?.summary.leave ?? '–', tone: 'text-primary' },
               { label: 'Date', value: d ? formatDate(date).replace(/ \d{4}$/, '') : '–' },
            ]}
         />

         {d && d.rows.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No one reports to you</EmptyTitle>
                  <EmptyDescription>The team view lists your direct reports.</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <Card
               className={cn(
                  'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
                  data.isFetching && 'opacity-70',
               )}
            >
               <Table>
                  <TableHeader className='bg-muted/60'>
                     <TableRow className='hover:bg-transparent'>
                        {['Employee', 'Department', 'Status', 'Check in', 'Check out', 'Worked'].map((h) => (
                           <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                              {h}
                           </TableHead>
                        ))}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                     {!d &&
                        Array.from({ length: 6 }, (_, i) => (
                           <TableRow key={i}>
                              <TableCell colSpan={6}>
                                 <Skeleton className='h-6' />
                              </TableCell>
                           </TableRow>
                        ))}
                     {rows.map((r) => {
                        const meta = STATUS[r.status as DayStatus];
                        return (
                           <TableRow key={r.id} className='cursor-pointer' onClick={() => onOpen(r.id)}>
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
                              <TableCell className='text-sm'>{label(DEPARTMENTS, r.department)}</TableCell>
                              <TableCell>
                                 <Badge className={cn('rounded-full border-0', meta.chip)}>
                                    {r.leave ? r.leave.name : meta.label}
                                 </Badge>
                              </TableCell>
                              <TableCell
                                 className={cn(
                                    'text-sm tabular-nums',
                                    r.status === 'late' && 'font-semibold text-warning',
                                 )}
                              >
                                 {timeIn(r.checkIn, tz)}
                              </TableCell>
                              <TableCell className='text-sm tabular-nums'>{timeIn(r.checkOut, tz)}</TableCell>
                              <TableCell className='text-sm tabular-nums'>{hoursText(r.hours)}</TableCell>
                           </TableRow>
                        );
                     })}
                  </TableBody>
               </Table>
            </Card>
         )}
      </div>
   );
}

export function AttendanceView({
   today,
   selfId,
   canSeeTeam,
   isHr,
}: {
   today: string;
   selfId: number | null;
   canSeeTeam: boolean;
   isHr: boolean;
}) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const requestedTab = params.get('tab');
   const tab =
      requestedTab === 'team' && canSeeTeam
         ? 'team'
         : requestedTab === 'corrections' && (selfId || canSeeTeam)
           ? 'corrections'
           : 'me';
   const month = params.get('month') ?? today.slice(0, 7);
   const date = params.get('date') ?? today;
   const viewing = Number(params.get('employee')) || null;
   const pendingFixes = useQuery({ ...trpc.correction.pendingCount.queryOptions(), enabled: canSeeTeam });
   const person = useQuery({
      ...trpc.employee.profile.queryOptions({ id: viewing ?? 0 }),
      enabled: !!viewing,
   });

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>Time</p>
               <h1 className='text-3xl font-extrabold'>Attendance</h1>
               <p className='text-muted-foreground'>Check in, see your month and who is in today.</p>
            </div>
            {(canSeeTeam || selfId) && !viewing && (
               <Tabs
                  value={tab}
                  onValueChange={(v) =>
                     setParams({ tab: v === 'me' ? null : String(v), view: null, fix: null })
                  }
               >
                  <TabsList>
                     <TabsTrigger value='me'>My attendance</TabsTrigger>
                     {canSeeTeam && (
                        <TabsTrigger value='team'>
                           <Users className='size-4' />
                           {isHr ? 'Who’s in' : 'My team'}
                        </TabsTrigger>
                     )}
                     <TabsTrigger value='corrections'>
                        <Wrench className='size-4' />
                        Corrections
                        {(pendingFixes.data ?? 0) > 0 && (
                           <span className='ml-1 rounded-full bg-brand-accent px-1.5 text-xs font-bold text-white'>
                              {pendingFixes.data}
                           </span>
                        )}
                     </TabsTrigger>
                  </TabsList>
               </Tabs>
            )}
         </div>

         {viewing ? (
            <div className='flex flex-col gap-5'>
               <div className='flex flex-wrap items-center gap-3'>
                  <Button
                     variant='ghost'
                     className='rounded-full'
                     render={<Link href={`/attendance?tab=team&date=${date}`} />}
                     nativeButton={false}
                  >
                     <ArrowLeft />
                     Back
                  </Button>
                  {person.data && (
                     <span className='flex items-center gap-3'>
                        <PersonAvatar
                           name={`${person.data.firstName} ${person.data.lastName}`}
                           photoUrl={person.data.photoUrl}
                        />
                        <span>
                           <span className='block font-bold'>
                              {person.data.firstName} {person.data.lastName}
                           </span>
                           <span className='block text-xs text-muted-foreground'>
                              {person.data.designation}
                           </span>
                        </span>
                     </span>
                  )}
               </div>
               <MonthView
                  employeeId={viewing}
                  month={month}
                  today={today}
                  onMonth={(m) => setParams({ month: m })}
               />
            </div>
         ) : tab === 'corrections' ? (
            <Corrections today={today} hasProfile={!!selfId} canApprove={canSeeTeam} isHr={isHr} />
         ) : tab === 'team' ? (
            <DailyView
               date={date}
               today={today}
               onDate={(d) => setParams({ date: d === today ? null : d })}
               onOpen={(id) => setParams({ employee: String(id), month: date.slice(0, 7) })}
            />
         ) : selfId ? (
            <div className='flex flex-col gap-6'>
               <TodayCard />
               <MonthView
                  employeeId={selfId}
                  month={month}
                  today={today}
                  onMonth={(m) => setParams({ month: m === today.slice(0, 7) ? null : m })}
               />
            </div>
         ) : (
            <Panel title='No employee profile'>
               <p className='text-sm text-muted-foreground'>
                  This account isn’t linked to an employee, so it has no attendance.
               </p>
            </Panel>
         )}
      </div>
   );
}
