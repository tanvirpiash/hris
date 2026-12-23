'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { hoursText } from '@/components/work/status';
import { useUrlState } from '@/hooks/use-url-state';
import { dateLabel } from '@/lib/calendar';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Report = RouterOutputs['report']['monthly'];
type Department = (typeof DEPARTMENTS)[number][0];

const pct = (rate: number | null) => (rate === null ? '—' : `${Math.round(rate * 100)}%`);
const num = (n: number) => (n % 1 ? n.toFixed(1) : String(n));
const monthName = (month: string) =>
   new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
   });

/** Colour for an attendance rate: good, borderline, poor. */
const rateTone = (rate: number | null) =>
   rate === null ? 'bg-muted' : rate >= 0.9 ? 'bg-success' : rate >= 0.75 ? 'bg-highlight' : 'bg-destructive';

function Tiles({ report }: { report: Report | undefined }) {
   const e = report?.employees ?? [];
   const sum = (f: (x: Report['employees'][number]) => number) => e.reduce((n, x) => n + f(x), 0);
   const expected = sum((x) => x.workingDays - x.leaveDays);
   const items = [
      { label: 'Headcount', value: report ? e.length : '–' },
      {
         label: 'Attendance rate',
         value: report ? pct(expected > 0 ? Math.min(1, sum((x) => x.present) / expected) : null) : '–',
         tone: 'text-success',
      },
      { label: 'Late arrivals', value: report ? sum((x) => x.late) : '–', tone: 'text-warning' },
      { label: 'Absences', value: report ? sum((x) => x.absent) : '–', tone: 'text-destructive' },
      { label: 'Leave days', value: report ? num(sum((x) => x.leaveDays)) : '–', tone: 'text-primary' },
      { label: 'Missed check-outs', value: report ? sum((x) => x.missedCheckouts) : '–' },
   ];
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

function Head({ cols }: { cols: string[] }) {
   return (
      <TableHeader className='bg-muted/60'>
         <TableRow className='hover:bg-transparent'>
            {cols.map((h) => (
               <TableHead
                  key={h}
                  className='h-10 text-xs font-semibold whitespace-nowrap text-muted-foreground'
               >
                  {h}
               </TableHead>
            ))}
         </TableRow>
      </TableHeader>
   );
}

function SkeletonRows({ cols, rows = 5 }: { cols: number; rows?: number }) {
   return Array.from({ length: rows }, (_, i) => (
      <TableRow key={i}>
         <TableCell colSpan={cols}>
            <Skeleton className='h-6' />
         </TableCell>
      </TableRow>
   ));
}

function Departments({ report, fetching }: { report: Report | undefined; fetching: boolean }) {
   const cols = [
      'Department',
      'People',
      'Attendance',
      'Late',
      'Absent',
      'Leave days',
      'Missed check-outs',
      'Avg day',
   ];
   return (
      <section className='flex flex-col gap-3'>
         <h2 className='text-lg font-bold'>By department</h2>
         <Card
            className={cn(
               'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
               fetching && 'opacity-70',
            )}
         >
            <Table>
               <Head cols={cols} />
               <TableBody>
                  {!report && <SkeletonRows cols={cols.length} />}
                  {report?.departments.map((d) => (
                     <TableRow key={d.department}>
                        <TableCell className='font-semibold'>{label(DEPARTMENTS, d.department)}</TableCell>
                        <TableCell className='tabular-nums'>{d.headcount}</TableCell>
                        <TableCell>
                           <span className='flex items-center gap-2'>
                              <span className='h-1.5 w-24 overflow-hidden rounded-full bg-muted'>
                                 <span
                                    className={cn('block h-full rounded-full', rateTone(d.attendanceRate))}
                                    style={{ width: `${Math.round((d.attendanceRate ?? 0) * 100)}%` }}
                                 />
                              </span>
                              <span className='text-sm tabular-nums'>{pct(d.attendanceRate)}</span>
                           </span>
                        </TableCell>
                        <TableCell className='tabular-nums'>{d.late}</TableCell>
                        <TableCell className='tabular-nums'>{d.absent}</TableCell>
                        <TableCell className='tabular-nums'>{num(d.leaveDays)}</TableCell>
                        <TableCell className='tabular-nums'>{d.missedCheckouts}</TableCell>
                        <TableCell className='tabular-nums'>{hoursText(d.avgHours)}</TableCell>
                     </TableRow>
                  ))}
               </TableBody>
            </Table>
         </Card>
      </section>
   );
}

function Employees({ report, fetching }: { report: Report | undefined; fetching: boolean }) {
   const [filter, setFilter] = useState('');
   const q = filter.trim().toLowerCase();
   const rows = (report?.employees ?? []).filter(
      (e) => !q || e.name.toLowerCase().includes(q) || (e.code ?? '').toLowerCase().includes(q),
   );
   const cols = [
      'Employee',
      'Department',
      'Working days',
      'Present',
      'Late',
      'Absent',
      'Leave',
      'Avg day',
      'Missed check-outs',
      'Attendance',
   ];
   return (
      <section className='flex flex-col gap-3'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='text-lg font-bold'>By employee</h2>
            <div className='relative'>
               <Search className='pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground' />
               <Input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder='Filter by name or ID'
                  aria-label='Filter employees'
                  className='h-10 w-64 rounded-full bg-card pl-10'
               />
            </div>
         </div>
         <Card
            className={cn(
               'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
               fetching && 'opacity-70',
            )}
         >
            <Table>
               <Head cols={cols} />
               <TableBody>
                  {!report && <SkeletonRows cols={cols.length} rows={8} />}
                  {report && rows.length === 0 && (
                     <TableRow>
                        <TableCell
                           colSpan={cols.length}
                           className='py-8 text-center text-sm text-muted-foreground'
                        >
                           No one matches that filter.
                        </TableCell>
                     </TableRow>
                  )}
                  {rows.map((e) => (
                     <TableRow key={e.id}>
                        <TableCell>
                           <span className='block font-semibold'>{e.name}</span>
                           <span className='block text-xs text-muted-foreground'>
                              {e.code} · {e.designation ?? '—'}
                           </span>
                        </TableCell>
                        <TableCell className='text-sm'>{label(DEPARTMENTS, e.department)}</TableCell>
                        <TableCell className='tabular-nums'>{e.workingDays}</TableCell>
                        <TableCell className='tabular-nums'>{e.present}</TableCell>
                        <TableCell className={cn('tabular-nums', e.late > 0 && 'text-warning')}>
                           {e.late}
                        </TableCell>
                        <TableCell className={cn('tabular-nums', e.absent > 0 && 'text-destructive')}>
                           {e.absent}
                        </TableCell>
                        <TableCell className='tabular-nums'>{num(e.leaveDays)}</TableCell>
                        <TableCell className='tabular-nums'>{hoursText(e.avgHours)}</TableCell>
                        <TableCell className='tabular-nums'>{e.missedCheckouts}</TableCell>
                        <TableCell className='font-semibold tabular-nums'>{pct(e.attendanceRate)}</TableCell>
                     </TableRow>
                  ))}
               </TableBody>
            </Table>
         </Card>
      </section>
   );
}

export function ReportsView({ today }: { today: string }) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const thisMonth = today.slice(0, 7);
   const requested = params.get('month');
   const month =
      requested && /^\d{4}-\d{2}$/.test(requested) && requested <= thisMonth ? requested : thisMonth;
   const department = (params.get('department') ?? undefined) as Department | undefined;
   const { data, isFetching, error } = useQuery(
      trpc.report.monthly.queryOptions({ month, department }, { placeholderData: keepPreviousData }),
   );
   const download = `/api/export/monthly?${new URLSearchParams({
      month,
      ...(department ? { department } : {}),
   }).toString()}`;
   const partial = data && data.through && data.through < data.end;

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>Insights</p>
               <h1 className='text-3xl font-extrabold'>Reports</h1>
               <p className='text-muted-foreground'>
                  Monthly attendance and leave, by department and person.
               </p>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
               <Input
                  type='month'
                  value={month}
                  max={thisMonth}
                  onChange={(e) =>
                     setParams({
                        month: e.target.value && e.target.value !== thisMonth ? e.target.value : null,
                     })
                  }
                  className='h-10 w-44 rounded-full bg-card'
                  aria-label='Month'
               />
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
               <Button
                  className='rounded-full'
                  render={<a href={download} download aria-label='Download Excel' />}
                  nativeButton={false}
               >
                  <Download />
                  Download Excel
               </Button>
            </div>
         </div>

         <p className='-mt-3 text-sm text-muted-foreground'>
            {monthName(month)}
            {department && ` · ${label(DEPARTMENTS, department)}`}
            {partial && ` · up to ${dateLabel(data.through!)} (month to date)`}
         </p>

         {error ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>Couldn’t load the report</EmptyTitle>
                  <EmptyDescription>{error.message}</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : data && data.employees.length === 0 ? (
            <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>No one to report on</EmptyTitle>
                  <EmptyDescription>No employees match this month and department.</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : (
            <>
               <Tiles report={data} />
               <Departments report={data} fetching={isFetching} />
               <Employees report={data} fetching={isFetching} />
            </>
         )}
      </div>
   );
}
