import type { Metadata } from 'next';
import { Building2 } from 'lucide-react';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { viewerOf } from '@/server/api/access';
import { SignOutButton } from './sign-out-button';

export const metadata: Metadata = { title: 'No company' };

/** For accounts that don't belong to any company (yet). */
export default async function NoCompanyPage() {
   const session = await requireSession();
   const viewer = await viewerOf(session.user);
   if (viewer.orgId !== null) redirect('/');
   if (viewer.isSuperAdmin) redirect('/platform');
   return (
      <main className='app-wash flex min-h-screen items-center justify-center p-6'>
         <div className='flex max-w-md flex-col items-center gap-4 rounded-2xl bg-card p-8 text-center shadow-soft ring-1 ring-border'>
            <span className='flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground'>
               <Building2 className='size-6' />
            </span>
            <h1 className='text-xl font-bold'>You’re not part of a company yet</h1>
            <p className='text-sm text-muted-foreground'>
               Signed in as {session.user.email}. Ask your HR team to add you, then sign in again.
            </p>
            <SignOutButton />
         </div>
      </main>
   );
}
