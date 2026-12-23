'use client';

import { PersonAvatar } from '@/components/people/person-avatar';
import { eachDate, rangeLabel, weekdayOf } from '@/lib/calendar';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';

type Calendar = RouterOutputs['leave']['calendar'];
type Entry = Calendar['entries'][number];
type Overlap = RouterOutputs['leave']['overlaps'][number];

const WEEKDAY_INITIAL = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Striped fill for pending leave, in the leave type's colour. */
const pendingFill = (color: string) =>
   `repeating-linear-gradient(135deg, ${color}55 0 4px, transparent 4px 8px)`;

/** Is someone off on this date (leave entry covering it)? */
const covers = (e: Entry, date: string) => e.startDate <= date && e.endDate >= date;

/**
 * Month timeline of who is off: one row per person, one narrow column per day. Approved leave is
 * solid, pending is striped with a dashed outline, half days are half height. The "Off" row counts
 * people per day and flags clashes (3+ people, or 30% of the people shown).
 */
export function TeamLeaveCalendar({ data }: { data: Calendar }) {
   const today = data.today;
   const days = [...eachDate(data.start, data.end)];
   const holidays = new Map(data.holidays.map((h) => [h.date, h.name]));
   const offDay = (date: string) => !data.workDays.includes(weekdayOf(date)) || holidays.has(date);
   const entriesOf = new Map<number, Entry[]>();
   for (const e of data.entries) entriesOf.set(e.employeeId, [...(entriesOf.get(e.employeeId) ?? []), e]);
   const clashAt = Math.max(3, Math.ceil(data.people.length * 0.3));
   const offCount = (date: string) =>
      offDay(date)
         ? 0
         : data.people.filter((p) => (entriesOf.get(p.id) ?? []).some((e) => covers(e, date))).length;

   const dayCell = (date: string) =>
      cn(
         'h-9 w-7 shrink-0 border-l border-border/60',
         offDay(date) && 'bg-muted/70',
         date === today && 'bg-primary/8',
      );

   return (
      <div className='flex flex-col gap-3'>
         <div className='overflow-x-auto'>
            <div className='w-max min-w-full text-xs'>
               {/* Header: day numbers and weekday initials. */}
               <div className='flex items-end border-b'>
                  <div className='sticky left-0 z-10 w-52 shrink-0 bg-card px-2 pb-1.5 font-semibold text-muted-foreground'>
                     {data.people.length} {data.people.length === 1 ? 'person' : 'people'} off this month
                  </div>
                  {days.map((d) => (
                     <div
                        key={d}
                        title={holidays.get(d) ?? undefined}
                        className={cn(
                           'flex w-7 shrink-0 flex-col items-center pb-1 tabular-nums',
                           offDay(d) ? 'text-muted-foreground/70' : 'text-muted-foreground',
                           holidays.has(d) && 'text-brand-accent',
                           d === today && 'font-bold text-primary',
                        )}
                     >
                        <span className='text-[10px]'>{WEEKDAY_INITIAL[weekdayOf(d)]}</span>
                        <span>{Number(d.slice(8))}</span>
                     </div>
                  ))}
               </div>

               {data.people.map((p) => {
                  const mine = entriesOf.get(p.id) ?? [];
                  return (
                     <div key={p.id} className='flex items-center border-b border-border/60'>
                        <div className='sticky left-0 z-10 flex w-52 shrink-0 items-center gap-2 bg-card px-2 py-1'>
                           <PersonAvatar name={p.name} photoUrl={p.photoUrl} className='size-7' />
                           <span className='min-w-0'>
                              <span className='block truncate font-semibold'>{p.name}</span>
                              <span className='block truncate text-[11px] text-muted-foreground'>
                                 {p.designation}
                              </span>
                           </span>
                        </div>
                        {days.map((d) => {
                           const e = mine.find((x) => covers(x, d));
                           const show = e && !offDay(d);
                           return (
                              <div
                                 key={d}
                                 className={cn(dayCell(d), 'flex items-center px-px')}
                                 title={
                                    show
                                       ? `${p.name} · ${e.type.name}${e.halfDay ? ' (half day)' : ''} · ${e.status}`
                                       : (holidays.get(d) ?? undefined)
                                 }
                              >
                                 {show && (
                                    <span
                                       className={cn(
                                          'block w-full rounded-sm',
                                          e.halfDay ? 'h-3.5' : 'h-7',
                                          e.status === 'pending' && 'border border-dashed',
                                       )}
                                       style={
                                          e.status === 'pending'
                                             ? {
                                                  background: pendingFill(e.type.color),
                                                  borderColor: e.type.color,
                                               }
                                             : { background: e.type.color }
                                       }
                                    />
                                 )}
                              </div>
                           );
                        })}
                     </div>
                  );
               })}

               {/* Footer: how many are off each day; clashes stand out. */}
               <div className='flex items-center'>
                  <div className='sticky left-0 z-10 w-52 shrink-0 bg-card px-2 py-1.5 font-semibold text-muted-foreground'>
                     Off
                  </div>
                  {days.map((d) => {
                     const n = offCount(d);
                     const clash = n >= clashAt;
                     return (
                        <div
                           key={d}
                           title={clash ? `${n} people off: check cover` : undefined}
                           className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center border-l border-border/60 tabular-nums',
                              offDay(d) && 'bg-muted/70',
                              n === 0 && 'text-muted-foreground/50',
                              clash && 'bg-destructive/15 font-bold text-destructive',
                           )}
                        >
                           {offDay(d) ? '' : n}
                        </div>
                     );
                  })}
               </div>
            </div>
         </div>

         <ul className='flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground'>
            <li className='flex items-center gap-1.5'>
               <span className='size-3 rounded-sm bg-primary' />
               Approved
            </li>
            <li className='flex items-center gap-1.5'>
               <span
                  className='size-3 rounded-sm border border-dashed border-primary'
                  style={{ background: pendingFill('var(--primary)') }}
               />
               Pending
            </li>
            <li className='flex items-center gap-1.5'>
               <span className='h-1.5 w-3 rounded-sm bg-primary' />
               Half day
            </li>
            <li className='flex items-center gap-1.5'>
               <span className='size-3 rounded-sm bg-muted' />
               Weekend or holiday
            </li>
            <li className='flex items-center gap-1.5'>
               <span className='size-3 rounded-sm bg-destructive/15' />
               {clashAt}+ people off
            </li>
         </ul>
      </div>
   );
}

/** "Also off then": teammates with leave in the same period (applying and approving). */
export function OverlapList({ items, className }: { items: Overlap[]; className?: string }) {
   if (!items.length) return null;
   const approved = items.some((i) => i.status === 'approved');
   return (
      <div
         className={cn(
            'rounded-xl px-4 py-3 text-sm',
            approved ? 'bg-highlight/15 text-foreground' : 'bg-muted/70 text-foreground',
            className,
         )}
      >
         <p className={cn('mb-1.5 font-semibold', approved && 'text-warning')}>
            Also off then ({items.length})
         </p>
         <ul className='flex flex-col gap-1'>
            {items.map((i) => (
               <li key={i.id} className='flex flex-wrap items-center gap-x-2 text-xs'>
                  <span className='size-2 rounded-full' style={{ background: i.type.color }} />
                  <span className='font-medium'>{i.name}</span>
                  <span className='text-muted-foreground'>
                     {i.type.name} · {rangeLabel(i.startDate, i.endDate)}
                     {i.halfDay && ' (half day)'}
                  </span>
                  {i.status === 'pending' && (
                     <span className='rounded-full bg-card px-1.5 text-[10px] font-semibold text-muted-foreground ring-1 ring-border'>
                        pending
                     </span>
                  )}
               </li>
            ))}
         </ul>
      </div>
   );
}
