'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, LogIn, LogOut, Palmtree, PartyPopper } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Panel } from '@/components/profile/info-card';
import { formatDate } from '@/components/profile/value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/react';
import { hoursText, STATUS, timeIn } from './status';

/** Re-renders every 30 s so the running hours stay current. */
function useNow() {
   const [now, setNow] = useState(() => Date.now());
   useEffect(() => {
      const t = setInterval(() => setNow(Date.now()), 30_000);
      return () => clearInterval(t);
   }, []);
   return now;
}

/** Today's check-in / check-out for the signed-in employee. */
export function TodayCard({ className }: { className?: string }) {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const now = useNow();
   const today = useQuery(trpc.attendance.today.queryOptions());
   const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.attendance.pathKey() });
   const checkIn = useMutation(
      trpc.attendance.checkIn.mutationOptions({
         onSuccess: (r) => {
            toast.success(r.late ? 'Checked in (a little late today)' : 'Checked in. Have a great day!');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const checkOut = useMutation(
      trpc.attendance.checkOut.mutationOptions({
         onSuccess: (r) => {
            toast.success(`Checked out after ${hoursText(r.hours)}`);
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   if (today.isPending) return <Skeleton className={cn('h-44 rounded-2xl', className)} />;
   if (today.error) return null;
   const t = today.data;
   const tz = t.rules.timezone;
   const running = t.checkIn && !t.checkOut ? (now - new Date(t.checkIn).getTime()) / 3_600_000 : t.hours;
   const off = t.status === 'holiday' || t.status === 'weekend' || t.status === 'leave';
   const meta = STATUS[t.status];

   return (
      <Panel
         title='Today'
         description={formatDate(t.date)}
         className={className}
         action={
            <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', meta.chip)}>
               {t.holidayName ?? meta.label}
            </span>
         }
      >
         <div className='flex flex-wrap items-center gap-6'>
            <div className='grid grid-cols-3 gap-6 text-sm'>
               <div>
                  <p className='eyebrow'>Check in</p>
                  <p className='text-xl font-extrabold tabular-nums'>{timeIn(t.checkIn, tz)}</p>
               </div>
               <div>
                  <p className='eyebrow'>Check out</p>
                  <p className='text-xl font-extrabold tabular-nums'>{timeIn(t.checkOut, tz)}</p>
               </div>
               <div>
                  <p className='eyebrow'>Worked</p>
                  <p className='text-xl font-extrabold tabular-nums'>{hoursText(running)}</p>
               </div>
            </div>
            <div className='ml-auto'>
               {off && !t.checkIn ? (
                  <span className='inline-flex items-center gap-2 text-sm text-muted-foreground'>
                     {t.status === 'holiday' ? (
                        <PartyPopper className='size-4' />
                     ) : (
                        <Palmtree className='size-4' />
                     )}
                     {t.status === 'leave' ? 'Enjoy your leave' : 'No work today'}
                  </span>
               ) : !t.checkIn ? (
                  <Button
                     size='lg'
                     className='h-12 rounded-full px-6 text-base'
                     onClick={() => checkIn.mutate()}
                     disabled={checkIn.isPending}
                  >
                     <LogIn />
                     Check in
                  </Button>
               ) : !t.checkOut ? (
                  <Button
                     size='lg'
                     variant='outline'
                     className='h-12 rounded-full px-6 text-base'
                     onClick={() => checkOut.mutate()}
                     disabled={checkOut.isPending}
                  >
                     <LogOut />
                     Check out
                  </Button>
               ) : (
                  <span className='inline-flex items-center gap-2 text-sm text-muted-foreground'>
                     <Clock className='size-4' />
                     Done for today
                  </span>
               )}
            </div>
         </div>
         <p className='mt-3 text-xs text-muted-foreground'>
            Office hours {t.rules.officeStart}–{t.rules.officeEnd} · late after {t.rules.graceMinutes} min ·
            times in {tz}
         </p>
      </Panel>
   );
}
