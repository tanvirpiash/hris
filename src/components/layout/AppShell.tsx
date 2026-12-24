'use client';

import { Building2, Check, KeyRound, LogOut, Settings, ShieldCheck, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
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
import { switchCompany } from '@/app/(withNav)/actions';
import { isNavItemActive, NAV_ITEMS } from './nav-items';
import { ChangePasswordDialog } from './change-password-dialog';
import { NotificationBell } from './notification-bell';

export type ShellUser = {
   name: string;
   email: string;
   /** HR in the active company. */
   isHr: boolean;
   /** Platform owner (manages companies). */
   isSuperAdmin: boolean;
   photoUrl: string | null;
   designation: string | null;
};

export type ShellCompany = {
   id: number;
   name: string;
   memberships: { id: number; name: string; role: 'hr' | 'employee' }[];
};

function Brand({ company }: { company: string }) {
   return (
      <Link href='/' className='flex min-w-0 items-center gap-2.5'>
         <LogoMark className='size-8 shrink-0' />
         <span className='flex min-w-0 flex-col leading-none'>
            <span className='text-lg font-bold tracking-tight'>
               HRIS<span className='text-brand-accent'>.</span>
            </span>
            {/* Which company you're in, always visible. */}
            <span className='max-w-36 truncate text-[11px] font-medium text-muted-foreground'>{company}</span>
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

function UserMenu({ user, company }: { user: ShellUser; company: ShellCompany }) {
   const router = useRouter();
   const [switching, startSwitch] = useTransition();
   const queryClient = useQueryClient();
   const [changingPassword, setChangingPassword] = useState(false);

   function onSwitch(orgId: number, name: string) {
      startSwitch(async () => {
         const result = await switchCompany(orgId);
         if (!result.ok) {
            toast.error(result.error);
            return;
         }
         toast.success(`Switched to ${name}`);
         // Everything cached in the browser belongs to the previous company: drop it all.
         queryClient.clear();
         router.push('/');
         router.refresh();
      });
   }

   async function handleSignOut() {
      const { error } = await authClient.signOut();
      if (error) {
         toast.error(error.message ?? 'Could not sign out');
         return;
      }
      // Nothing cached for this person may be shown to whoever signs in next on this tab.
      queryClient.clear();
      router.push('/sign-in');
      router.refresh();
   }

   return (
      <>
         <DropdownMenu>
            <DropdownMenuTrigger
               render={<Button variant='ghost' className='h-10 gap-2.5 rounded-full pr-3 pl-1 lg:pr-1' />}
               aria-label='Open user menu'
            >
               <PersonAvatar name={user.name} photoUrl={user.photoUrl} className='size-8' />
               <span className='hidden flex-col items-start leading-tight sm:flex lg:hidden'>
                  <span className='text-sm font-semibold'>{user.name}</span>
                  <span className='text-xs text-muted-foreground'>
                     {user.isHr ? 'HR admin' : user.designation}
                  </span>
               </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='min-w-56'>
               <DropdownMenuLabel>
                  <p className='text-sm font-semibold'>{user.name}</p>
                  <p className='truncate text-xs font-normal text-muted-foreground'>{user.email}</p>
                  <p className='mt-1 truncate text-xs font-normal text-muted-foreground'>
                     {company.name} · {user.isHr ? 'HR' : 'Employee'}
                  </p>
               </DropdownMenuLabel>
               {company.memberships.length > 1 && (
                  <>
                     <DropdownMenuSeparator />
                     <DropdownMenuLabel className='text-xs font-normal text-muted-foreground'>
                        Switch company
                     </DropdownMenuLabel>
                     {company.memberships.map((m) => (
                        <DropdownMenuItem
                           key={m.id}
                           disabled={switching || m.id === company.id}
                           onClick={() => onSwitch(m.id, m.name)}
                        >
                           <Building2 className='h-4 w-4' />
                           <span className='flex-1 truncate'>{m.name}</span>
                           {m.id === company.id ? (
                              <Check className='h-4 w-4' />
                           ) : (
                              <span className='text-xs text-muted-foreground'>
                                 {m.role === 'hr' ? 'HR' : ''}
                              </span>
                           )}
                        </DropdownMenuItem>
                     ))}
                  </>
               )}
               <DropdownMenuSeparator />
               <DropdownMenuItem onClick={() => router.push('/profile')}>
                  <UserRound className='h-4 w-4' />
                  My profile
               </DropdownMenuItem>
               {user.isHr && (
                  // Company settings live here rather than in the tabs, which are full on laptop screens.
                  <DropdownMenuItem onClick={() => router.push('/settings')}>
                     <Settings className='h-4 w-4' />
                     Company settings
                  </DropdownMenuItem>
               )}
               <DropdownMenuItem onClick={() => setChangingPassword(true)}>
                  <KeyRound className='h-4 w-4' />
                  Change password
               </DropdownMenuItem>
               {user.isSuperAdmin && (
                  <DropdownMenuItem onClick={() => router.push('/platform')}>
                     <ShieldCheck className='h-4 w-4' />
                     Platform admin
                  </DropdownMenuItem>
               )}
               <DropdownMenuSeparator />
               <DropdownMenuItem variant='destructive' onClick={() => void handleSignOut()}>
                  <LogOut className='h-4 w-4' />
                  Sign out
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
         <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      </>
   );
}

/**
 * People-first shell: no sidebar. A light top bar with the brand, pill tabs and the person signed
 * in; on small screens the tabs move to a second row.
 */
export function AppShell({
   user,
   company,
   children,
}: {
   user: ShellUser;
   company: ShellCompany;
   children: React.ReactNode;
}) {
   const isHr = user.isHr;
   return (
      <div className='flex h-dvh flex-col overflow-hidden'>
         <header className='sticky top-0 z-40 shrink-0 border-b border-nav-border bg-nav/90 text-nav-foreground backdrop-blur'>
            <div className='mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:px-6'>
               <Brand company={company.name} />
               <NavTabs isHr={isHr} compact className='hidden lg:flex' />
               <div className='ml-auto flex items-center gap-2'>
                  <ThemeToggle />
                  <NotificationBell />
                  <UserMenu user={user} company={company} />
               </div>
            </div>
            <NavTabs isHr={isHr} className='no-scrollbar overflow-x-auto px-3 pb-2 lg:hidden' />
         </header>
         <main className='app-wash min-w-0 flex-1 overflow-y-auto'>
            <div className='mx-auto max-w-7xl p-4 md:p-6 lg:p-8'>{children}</div>
         </main>
      </div>
   );
}
