'use client';

import type { DayStatus } from '@/lib/calendar';
import { weekdayOf } from '@/lib/calendar';
import { cn } from '@/lib/utils';
import { hoursText, STATUS, timeIn } from './status';

type Day = {
   date: string;
   status: DayStatus;
   checkIn: Date | string | null;
   checkOut: Date | string | null;
   hours: number;
   holidayName: string | null;
   leave: { name: string; color: string; halfDay: boolean } | null;
};

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A month grid: each day shows its status, check-in / out, leave type or holiday name. */
export function MonthCalendar({ days, timezone, today }: { days: Day[]; timezone: string; today: string }) {
   const lead = days[0] ? weekdayOf(days[0].date) : 0;
   return (
      <div className='overflow-x-auto'>
         <div className='grid min-w-[700px] grid-cols-7 gap-1.5'>
            {WEEK.map((w) => (
               <div key={w} className='px-2 pb-1 text-xs font-semibold text-muted-foreground'>
                  {w}
               </div>
            ))}
            {Array.from({ length: lead }, (_, i) => (
               <div key={`lead-${i}`} />
            ))}
            {days.map((d) => {
               const meta = STATUS[d.status];
               const isToday = d.date === today;
               return (
                  <div
                     key={d.date}
                     className={cn(
                        'flex min-h-24 flex-col gap-1 rounded-xl border p-2 text-xs',
                        meta.cell,
                        isToday && 'ring-2 ring-primary',
                     )}
                     title={`${d.date}: ${d.holidayName ?? d.leave?.name ?? meta.label}`}
                  >
                     <div className='flex items-center justify-between'>
                        <span
                           className={cn(
                              'text-sm font-bold tabular-nums',
                              d.status === 'weekend' && 'text-muted-foreground',
                           )}
                        >
                           {Number(d.date.slice(8))}
                        </span>
                        {d.status !== 'weekend' && d.status !== 'upcoming' && (
                           <span className={cn('size-2 rounded-full', meta.dot)} aria-hidden />
                        )}
                     </div>
                     {d.holidayName ? (
                        <span className='line-clamp-2 font-medium text-brand-accent'>{d.holidayName}</span>
                     ) : d.leave ? (
                        <span className='line-clamp-2 font-medium' style={{ color: d.leave.color }}>
                           {d.leave.name}
                           {d.leave.halfDay && ' (½)'}
                        </span>
                     ) : null}
                     {d.checkIn && (
                        <span className='mt-auto tabular-nums text-muted-foreground'>
                           <span className={cn(d.status === 'late' && 'font-semibold text-warning')}>
                              {timeIn(d.checkIn, timezone)}
                           </span>
                           {' – '}
                           {timeIn(d.checkOut, timezone)}
                           {d.checkOut && <span className='block text-[0.7rem]'>{hoursText(d.hours)}</span>}
                        </span>
                     )}
                     {d.status === 'absent' && (
                        <span className='mt-auto font-medium text-destructive'>Absent</span>
                     )}
                  </div>
               );
            })}
         </div>
      </div>
   );
}

/** Colour key under the calendar. */
export function StatusLegend() {
   const keys: DayStatus[] = ['present', 'late', 'absent', 'leave', 'holiday', 'weekend'];
   return (
      <ul className='flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground'>
         {keys.map((k) => (
            <li key={k} className='flex items-center gap-1.5'>
               <span className={cn('size-2.5 rounded-full', STATUS[k].dot)} />
               {STATUS[k].label}
            </li>
         ))}
      </ul>
   );
}
