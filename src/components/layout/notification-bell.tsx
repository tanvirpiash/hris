'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
   Bell,
   CalendarCheck,
   CalendarDays,
   CheckCheck,
   Clock,
   type LucideIcon,
   MailCheck,
   HandCoins,
   Wallet,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/react';

const ICON: Record<string, LucideIcon> = {
   leave_requested: CalendarDays,
   leave_decided: CalendarDays,
   correction_requested: CalendarCheck,
   correction_decided: CalendarCheck,
   missed_checkout: Clock,
   payslip_ready: Wallet,
   loan_requested: HandCoins,
   loan_decided: HandCoins,
   loan_repaid: HandCoins,
};

/** Header bell: unread badge, latest notices, mark read, email opt-in. Polls every minute. */
export function NotificationBell() {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const router = useRouter();
   const [open, setOpen] = useState(false);
   const list = useQuery(
      trpc.notification.list.queryOptions(undefined, {
         refetchInterval: 60_000,
         refetchOnWindowFocus: true,
      }),
   );
   const prefs = useQuery({ ...trpc.notification.preferences.queryOptions(), enabled: open });
   const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.notification.pathKey() });
   const markRead = useMutation(trpc.notification.markRead.mutationOptions({ onSuccess: refresh }));
   const markAll = useMutation(trpc.notification.markAllRead.mutationOptions({ onSuccess: refresh }));
   const setEmail = useMutation(
      trpc.notification.setEmail.mutationOptions({
         onSuccess: (_r, v) => {
            toast.success(v.enabled ? 'You’ll get these by email too' : 'Email notifications off');
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const unread = list.data?.unread ?? 0;
   const items = list.data?.items ?? [];

   return (
      <Popover open={open} onOpenChange={setOpen}>
         <PopoverTrigger
            render={
               <Button
                  variant='ghost'
                  size='icon'
                  className='relative rounded-full'
                  aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
               />
            }
         >
            <Bell className='size-5' />
            {unread > 0 && (
               <span className='absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-accent px-1 text-[10px] font-bold text-white'>
                  {unread > 9 ? '9+' : unread}
               </span>
            )}
         </PopoverTrigger>
         <PopoverContent align='end' sideOffset={8} className='w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0'>
            <div className='flex items-center justify-between border-b px-4 py-3'>
               <p className='font-semibold'>Notifications</p>
               <Button
                  variant='ghost'
                  size='sm'
                  className='h-7 rounded-full text-xs'
                  disabled={!unread || markAll.isPending}
                  onClick={() => markAll.mutate()}
               >
                  <CheckCheck className='size-3.5' />
                  Mark all read
               </Button>
            </div>
            <ul className='max-h-[min(26rem,60dvh)] overflow-y-auto'>
               {items.length === 0 && (
                  <li className='px-4 py-10 text-center text-sm text-muted-foreground'>
                     {list.isLoading ? 'Loading…' : 'You’re all caught up.'}
                  </li>
               )}
               {items.map((n) => {
                  const Icon = ICON[n.kind] ?? Bell;
                  return (
                     <li key={n.id} className='border-b last:border-b-0'>
                        <button
                           type='button'
                           className={cn(
                              'flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60',
                              !n.readAt && 'bg-accent/40',
                           )}
                           onClick={() => {
                              if (!n.readAt) markRead.mutate({ id: n.id });
                              setOpen(false);
                              if (n.href) router.push(n.href);
                           }}
                        >
                           <span
                              className={cn(
                                 'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full',
                                 n.kind === 'missed_checkout'
                                    ? 'bg-highlight/18 text-warning'
                                    : 'bg-primary/10 text-primary',
                              )}
                           >
                              <Icon className='size-4' />
                           </span>
                           <span className='min-w-0 flex-1'>
                              <span className={cn('block text-sm', !n.readAt && 'font-semibold')}>
                                 {n.title}
                              </span>
                              {n.body && (
                                 <span className='mt-0.5 line-clamp-2 block text-xs text-muted-foreground'>
                                    {n.body}
                                 </span>
                              )}
                              <span className='mt-1 block text-[11px] text-muted-foreground/80'>
                                 {formatDistanceToNowStrict(new Date(n.createdAt), { addSuffix: true })}
                              </span>
                           </span>
                           {!n.readAt && (
                              <span
                                 className='mt-2 size-2 shrink-0 rounded-full bg-brand-accent'
                                 aria-label='Unread'
                              />
                           )}
                        </button>
                     </li>
                  );
               })}
            </ul>
            <div className='flex items-center justify-between gap-3 border-t px-4 py-3 text-sm'>
               <label htmlFor='notify-email' className='flex items-center gap-2'>
                  <MailCheck className='size-4 text-muted-foreground' />
                  <span>
                     Email me too
                     {prefs.data && !prefs.data.emailAvailable && (
                        <span className='block text-xs text-muted-foreground'>
                           Email isn’t set up on this server yet
                        </span>
                     )}
                  </span>
               </label>
               <Switch
                  id='notify-email'
                  checked={prefs.data?.emailNotifications ?? false}
                  disabled={!prefs.data || setEmail.isPending}
                  onCheckedChange={(v) => setEmail.mutate({ enabled: v })}
               />
            </div>
         </PopoverContent>
      </Popover>
   );
}
