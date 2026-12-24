'use client';

import { barX, defineChart } from '@tanstack/charts';
import { Chart } from '@tanstack/charts/react';
import { scaleBand } from '@tanstack/charts/scales/band';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { tooltip } from '@tanstack/charts/tooltip';
import { useQuery } from '@tanstack/react-query';
import {
   ArrowRight,
   Cake,
   Check,
   Plus,
   PartyPopper,
   UserCheck,
   UserMinus,
   UserPlus,
   Users,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { PersonAvatar } from '@/components/people/person-avatar';
import { PersonCard } from '@/components/people/person-card';
import { Panel } from '@/components/profile/info-card';
import { formatDate } from '@/components/profile/value';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DEPARTMENTS, EMPLOYMENT_TYPES, label } from '@/lib/options';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Hr = RouterOutputs['employee']['hrOverview'];

const greeting = () => {
   const h = new Date().getHours();
   return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Circular progress (SVG) for profile completeness. */
function Ring({ percent }: { percent: number }) {
   const r = 42;
   const c = 2 * Math.PI * r;
   return (
      <svg viewBox='0 0 100 100' className='size-28 -rotate-90' aria-hidden>
         <circle cx='50' cy='50' r={r} fill='none' stroke='var(--muted)' strokeWidth='10' />
         <circle
            cx='50'
            cy='50'
            r={r}
            fill='none'
            stroke='var(--primary)'
            strokeWidth='10'
            strokeLinecap='round'
            strokeDasharray={c}
            strokeDashoffset={c * (1 - percent / 100)}
         />
      </svg>
   );
}

function MyOverview({ isHr }: { isHr: boolean }) {
   const trpc = useTRPC();
   const { data, isPending } = useQuery(trpc.employee.myOverview.queryOptions());
   if (isPending) return <Skeleton className='h-72 rounded-2xl' />;
   if (!data) return null;
   const { completeness: c } = data;
   const todo = c.items.filter((i) => !i.done);
   return (
      <div className='flex flex-col gap-6'>
         <Card className='relative gap-0 overflow-hidden rounded-2xl border-0 bg-[linear-gradient(120deg,var(--primary),color-mix(in_oklch,var(--brand-accent)_70%,var(--primary)))] px-6 py-7 text-primary-foreground shadow-soft md:px-8'>
            <div className='flex flex-wrap items-center gap-5'>
               <PersonAvatar
                  name={data.name}
                  photoUrl={data.photoUrl}
                  className='size-16 text-lg ring-4 ring-white/30'
               />
               <div>
                  <p className='text-sm text-white/80'>{greeting()},</p>
                  <h1 className='text-3xl font-extrabold text-white'>{data.firstName} 👋</h1>
                  <p className='text-white/85'>
                     {data.designation} · {label(DEPARTMENTS, data.department)} · with us since{' '}
                     {formatDate(data.joiningDate)}
                  </p>
               </div>
            </div>
            <PartyPopper aria-hidden className='absolute -right-4 -bottom-6 size-40 text-white/10' />
         </Card>

         <div className='grid gap-5 lg:grid-cols-[1.3fr_1fr]'>
            <Panel
               title='Your profile'
               description={
                  c.percent === 100
                     ? 'Everything is filled in. Nice work!'
                     : 'A complete profile helps HR help you.'
               }
            >
               <div className='flex flex-col gap-5 sm:flex-row sm:items-center'>
                  <div className='relative flex shrink-0 items-center justify-center'>
                     <Ring percent={c.percent} />
                     <span className='absolute text-2xl font-extrabold'>{c.percent}%</span>
                  </div>
                  <ul className='grid flex-1 gap-1.5 text-sm'>
                     {(todo.length ? todo : c.items).slice(0, 6).map((i) => (
                        <li key={i.key}>
                           <Link
                              href={i.section ? `/profile/${i.section}` : '/profile'}
                              className='group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-accent'
                           >
                              {/* Status chips, not circles: an empty circle reads as a radio button. */}
                              <span
                                 aria-hidden
                                 className={cn(
                                    'flex size-5 shrink-0 items-center justify-center rounded-md',
                                    i.done
                                       ? 'bg-success/12 text-success'
                                       : 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground',
                                 )}
                              >
                                 {i.done ? <Check className='size-3.5' /> : <Plus className='size-3.5' />}
                              </span>
                              <span className='sr-only'>{i.done ? 'Done:' : 'To do:'}</span>
                              <span className={cn('flex-1', i.done && 'text-muted-foreground line-through')}>
                                 {i.label}
                              </span>
                              {!i.done && (
                                 <ArrowRight className='size-4 text-primary opacity-0 transition-opacity group-hover:opacity-100' />
                              )}
                           </Link>
                        </li>
                     ))}
                  </ul>
               </div>
            </Panel>
            <Panel title='Your people'>
               {data.manager && (
                  <PersonCard
                     person={data.manager}
                     isHr={isHr}
                     className='mb-4 flex w-full items-center gap-3 bg-accent/60 p-3 hover:bg-accent'
                  >
                     <PersonAvatar name={data.manager.name} photoUrl={data.manager.photoUrl} />
                     <span className='min-w-0'>
                        <span className='eyebrow block'>Your manager</span>
                        <span className='block truncate font-semibold'>{data.manager.name}</span>
                        <span className='block truncate text-xs text-muted-foreground'>
                           {data.manager.designation}
                        </span>
                     </span>
                  </PersonCard>
               )}
               <p className='eyebrow mb-2'>Teammates</p>
               <div className='grid grid-cols-2 gap-1'>
                  {data.team.map((t) => (
                     <PersonCard
                        key={t.id}
                        person={t}
                        isHr={isHr}
                        className='flex min-w-0 items-center gap-2 px-2 py-1.5'
                     >
                        <PersonAvatar name={t.name} photoUrl={t.photoUrl} className='size-8' />
                        <span className='min-w-0'>
                           <span className='block truncate text-sm font-medium'>{t.name}</span>
                           <span className='block truncate text-xs text-muted-foreground'>
                              {t.designation}
                           </span>
                        </span>
                     </PersonCard>
                  ))}
                  {data.team.length === 0 && (
                     <p className='col-span-2 text-sm text-muted-foreground'>No teammates yet.</p>
                  )}
               </div>
            </Panel>
         </div>
      </div>
   );
}

function Stat({
   label: text,
   value,
   icon: Icon,
   tone,
}: {
   label: string;
   value: number;
   icon: typeof Users;
   tone: string;
}) {
   return (
      <Card className='flex-row items-center gap-4 rounded-2xl px-5 py-5 shadow-soft ring-border'>
         <span className={cn('flex size-12 items-center justify-center rounded-xl', tone)}>
            <Icon className='size-5' />
         </span>
         <div>
            <p className='text-3xl font-extrabold tabular-nums'>{value.toLocaleString()}</p>
            <p className='text-sm text-muted-foreground'>{text}</p>
         </div>
      </Card>
   );
}

function DepartmentChart({ rows }: { rows: Hr['byDepartment'] }) {
   const total = rows.reduce((n, r) => n + r.n, 0);
   const definition = useMemo(
      () =>
         defineChart({
            marks: [
               barX(
                  rows.map((r) => ({ department: label(DEPARTMENTS, r.department), people: r.n })),
                  {
                     x: 'people',
                     y: 'department',
                     fill: 'var(--chart-1)',
                     radius: { end: 6 },
                     maxThickness: 26,
                  },
               ),
            ],
            scales: {
               x: { scale: scaleLinear, nice: true, grid: true, axis: { ticks: { size: 0 }, line: false } },
               y: {
                  scale: () => scaleBand<string>().padding(0.3),
                  axis: { ticks: { size: 0 }, line: false },
               },
            },
            // The default tooltip labels values by channel ("x 14, y Engineering"): name them instead.
            tooltip: {
               use: tooltip,
               content: (points) => {
                  const datum = points[0]?.datum as { department: string; people: number } | undefined;
                  if (!datum) return { rows: [] };
                  const share = total ? Math.round((datum.people / total) * 100) : 0;
                  return {
                     title: datum.department,
                     color: 'var(--chart-1)',
                     rows: [
                        { label: 'People', value: String(datum.people) },
                        { label: 'Share of company', value: `${share}%` },
                     ],
                  };
               },
            },
         }),
      [rows, total],
   );
   return (
      <Chart
         definition={definition}
         height={Math.max(220, rows.length * 38)}
         initialWidth={560}
         ariaLabel='People per department'
      />
   );
}

function HrOverview() {
   const trpc = useTRPC();
   const { data, isPending } = useQuery(trpc.employee.hrOverview.queryOptions());
   if (isPending || !data) return <Skeleton className='h-96 rounded-2xl' />;
   const typeTotal = data.byType.reduce((n, t) => n + t.n, 0) || 1;
   const TYPE_COLOR = { full_time: 'bg-chart-1', contractual: 'bg-chart-2', intern: 'bg-chart-3' } as const;
   return (
      <div className='flex flex-col gap-5'>
         <div className='flex items-end justify-between gap-3'>
            <div>
               <p className='eyebrow text-primary'>HR overview</p>
               <h2 className='text-2xl font-extrabold'>The company today</h2>
            </div>
            <Link
               href='/employees'
               className='inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline'
            >
               Open directory
               <ArrowRight className='size-4' />
            </Link>
         </div>
         <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
            <Stat
               label='Active employees'
               value={data.active}
               icon={Users}
               tone='bg-accent text-accent-foreground'
            />
            <Stat
               label={`Joined in ${data.year}`}
               value={data.joinedThisYear}
               icon={UserPlus}
               tone='bg-brand-accent/15 text-brand-accent'
            />
            <Stat
               label='On leave'
               value={data.onLeave}
               icon={UserCheck}
               tone='bg-highlight/20 text-warning'
            />
            <Stat
               label='Resigned'
               value={data.resigned}
               icon={UserMinus}
               tone='bg-muted text-muted-foreground'
            />
         </div>
         <div className='grid gap-5 xl:grid-cols-[1.4fr_1fr]'>
            <Panel title='People per department'>
               <DepartmentChart rows={data.byDepartment} />
            </Panel>
            <div className='flex flex-col gap-5'>
               <Panel title='Employment type'>
                  <div className='flex h-3 overflow-hidden rounded-full bg-muted'>
                     {data.byType.map((t) => (
                        <div
                           key={t.type}
                           className={TYPE_COLOR[t.type]}
                           style={{ width: `${(t.n / typeTotal) * 100}%` }}
                        />
                     ))}
                  </div>
                  <ul className='mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm'>
                     {data.byType.map((t) => (
                        <li key={t.type} className='flex items-center gap-2'>
                           <span className={cn('size-2.5 rounded-full', TYPE_COLOR[t.type])} />
                           {label(EMPLOYMENT_TYPES, t.type)}{' '}
                           <span className='font-semibold tabular-nums'>{t.n}</span>
                        </li>
                     ))}
                  </ul>
               </Panel>
               <Panel title='Birthdays coming up' action={<Cake className='size-5 text-brand-accent' />}>
                  <ul className='flex flex-col gap-3'>
                     {data.birthdays.map((b) => (
                        <li key={b.id}>
                           <Link
                              href={`/employees/${b.id}`}
                              className='flex items-center gap-3 hover:text-primary'
                           >
                              <PersonAvatar name={b.name} photoUrl={b.photoUrl} className='size-9' />
                              <span className='min-w-0 flex-1'>
                                 <span className='block truncate text-sm font-semibold'>{b.name}</span>
                                 <span className='block truncate text-xs text-muted-foreground'>
                                    {b.designation}
                                 </span>
                              </span>
                              <span className='rounded-full bg-brand-accent/12 px-2.5 py-1 text-xs font-semibold text-brand-accent'>
                                 {b.inDays === 0
                                    ? 'Today 🎉'
                                    : b.inDays === 1
                                      ? 'Tomorrow'
                                      : `in ${b.inDays} days`}
                              </span>
                           </Link>
                        </li>
                     ))}
                     {data.birthdays.length === 0 && (
                        <p className='text-sm text-muted-foreground'>No birthdays in the next 30 days.</p>
                     )}
                  </ul>
               </Panel>
            </div>
         </div>
         <Panel title='Newest joiners'>
            <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
               {data.recent.map((r) => (
                  <Link
                     key={r.id}
                     href={`/employees/${r.id}`}
                     className='flex items-center gap-3 rounded-xl p-2 hover:bg-accent'
                  >
                     <PersonAvatar name={r.name} photoUrl={r.photoUrl} />
                     <span className='min-w-0'>
                        <span className='block truncate font-semibold'>{r.name}</span>
                        <span className='block truncate text-xs text-muted-foreground'>
                           {r.designation} · joined {formatDate(r.joiningDate)}
                        </span>
                     </span>
                  </Link>
               ))}
            </div>
         </Panel>
      </div>
   );
}

export function Overview({ isHr }: { isHr: boolean }) {
   return (
      <div className='flex flex-col gap-10'>
         <MyOverview isHr={isHr} />
         {isHr && <HrOverview />}
      </div>
   );
}
