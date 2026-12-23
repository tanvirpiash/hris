'use client';

import { LogOut, Settings, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { LogoMark } from '@/components/brand/logo-mark';
import { PersonAvatar } from '@/components/people/person-avatar';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { isNavItemActive, NAV_ITEMS } from './nav-items';
import { NotificationBell } from './notification-bell';

export type ShellUser = {
   name: string;
   email: string;
   role: string;
   photoUrl: string | null;
   designation: string | null;
};

function Brand() {
   return (
      <Link href='/' className='flex items-center gap-2.5'>
         <LogoMark className='size-8' />
         <span className='text-lg font-bold tracking-tight'>
            HRIS<span className='text-brand-accent'>.</span>
         </span>
      </Link>
   );
}

/** Pill tabs in the top bar (desktop) and along the bottom of it (mobile). */
function NavTabs({
   isHr,
   compact = false,
   className,
}: {
   isHr: boolean;
   /** Icon-only below `xl`, so every tab fits next to the brand and user menu. */
   compact?: boolean;
   className?: string;
}) {
   const pathname = usePathname();
   return (
      <nav className={cn('flex items-center gap-1', className)} aria-label='Main'>
         {NAV_ITEMS.filter((i) => !i.hrOnly || isHr).map((item) => {
            const active = isNavItemActive(item, pathname);
            const Icon = item.icon;
            return (
               <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  title={compact ? item.label : undefined}
                  className={cn(
                     'flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors',
                     compact && 'px-3',
                     active
                        ? 'bg-primary text-primary-foreground shadow-soft'
                        : 'text-nav-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
               >
                  <Icon className='size-4' />
                  <span className={cn(compact && 'sr-only xl:not-sr-only')}>{item.label}</span>
               </Link>
            );
         })}
      </nav>
   );
}

function UserMenu({ user }: { user: ShellUser }) {
   const router = useRouter();

   async function handleSignOut() {
      const { error } = await authClient.signOut();
      if (error) {
         toast.error(error.message ?? 'Could not sign out');
         return;
      }
      router.push('/sign-in');
      router.refresh();
   }

   return (
      <DropdownMenu>
         <DropdownMenuTrigger
            render={<Button variant='ghost' className='h-10 gap-2.5 rounded-full pr-3 pl-1 lg:pr-1' />}
            aria-label='Open user menu'
         >
            <PersonAvatar name={user.name} photoUrl={user.photoUrl} className='size-8' />
            <span className='hidden flex-col items-start leading-tight sm:flex lg:hidden'>
               <span className='text-sm font-semibold'>{user.name}</span>
               <span className='text-xs text-muted-foreground'>
                  {user.role === 'admin' ? 'HR admin' : user.designation}
               </span>
            </span>
         </DropdownMenuTrigger>
         <DropdownMenuContent align='end' className='min-w-56'>
            <DropdownMenuLabel>
               <p className='text-sm font-semibold'>{user.name}</p>
               <p className='truncate text-xs font-normal text-muted-foreground'>{user.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push('/profile')}>
               <UserRound className='h-4 w-4' />
               My profile
            </DropdownMenuItem>
            {user.role === 'admin' && (
               // Company settings live here rather than in the tabs, which are full on laptop screens.
               <DropdownMenuItem onClick={() => router.push('/settings')}>
                  <Settings className='h-4 w-4' />
                  Company settings
               </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant='destructive' onClick={() => void handleSignOut()}>
               <LogOut className='h-4 w-4' />
               Sign out
            </DropdownMenuItem>
         </DropdownMenuContent>
      </DropdownMenu>
   );
}

/**
 * People-first shell: no sidebar. A light top bar with the brand, pill tabs and the person signed
 * in; on small screens the tabs move to a second row.
 */
export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
   const isHr = user.role === 'admin';
   return (
      <div className='flex h-screen flex-col overflow-hidden'>
         <header className='sticky top-0 z-40 shrink-0 border-b border-nav-border bg-nav/90 text-nav-foreground backdrop-blur'>
            <div className='mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6'>
               <Brand />
               <NavTabs isHr={isHr} compact className='hidden lg:flex' />
               <div className='ml-auto flex items-center gap-2'>
                  <ThemeToggle />
                  <NotificationBell />
                  <UserMenu user={user} />
               </div>
            </div>
            <NavTabs isHr={isHr} className='overflow-x-auto px-3 pb-2 lg:hidden' />
         </header>
         <main className='app-wash min-w-0 flex-1 overflow-y-auto'>
            <div className='mx-auto max-w-7xl p-4 md:p-6 lg:p-8'>{children}</div>
         </main>
      </div>
   );
}
