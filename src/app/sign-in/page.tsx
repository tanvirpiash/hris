import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { LogoMark } from '@/components/brand/logo-mark';
import { PersonAvatar } from '@/components/people/person-avatar';
import { getSession } from '@/lib/session';
import { demoEnabled } from '@/server/demo';
import { SignInForm } from './_components/SignInForm';

export const metadata: Metadata = { title: 'Sign in' };

/** A friendly cluster of colleagues on the cover (initials only; nobody real). */
const FACES = ['Nusrat Jahan', 'Tanvir Ahmed', 'Sadia Rahman', 'Arif Hossain', 'Lamia Karim', 'Fahim Kabir'];

export default async function SignInPage() {
   if (await getSession()) redirect('/');

   return (
      <section className='grid min-h-dvh grid-cols-1 bg-background lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]'>
         <div className='relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(140deg,#5B3FA8_0%,#8a4fa0_55%,#E0758A_100%)] p-12 text-white lg:flex xl:p-16'>
            <div className='flex items-center gap-3'>
               <LogoMark className='size-11' />
               <span className='text-2xl font-extrabold tracking-tight'>
                  HRIS<span className='text-[#F5B97A]'>.</span>
               </span>
            </div>
            <div className='flex flex-col gap-8'>
               <div className='flex -space-x-3'>
                  {FACES.map((name) => (
                     <PersonAvatar
                        key={name}
                        name={name}
                        className='size-14 text-base ring-4 ring-white/25'
                     />
                  ))}
               </div>
               <h1 className='max-w-lg text-5xl leading-[1.05] font-extrabold'>
                  Your people, all in one place.
               </h1>
               <p className='max-w-md text-lg text-white/85'>
                  Profiles, qualifications, family and documents, kept up to date by the people themselves,
                  with everything HR needs one click away.
               </p>
            </div>
            <p className='text-sm text-white/70'>Self-service profiles · HR directory · Secure documents</p>
            <span
               aria-hidden
               className='absolute -top-24 -right-24 size-80 rounded-full bg-white/10 blur-2xl'
            />
            <span
               aria-hidden
               className='absolute -bottom-32 left-10 size-96 rounded-full bg-[#F5B97A]/25 blur-3xl'
            />
         </div>
         <div className='app-wash flex items-center justify-center px-4 py-10 md:px-12'>
            <div className='w-full max-w-sm'>
               <div className='mb-10 flex items-center gap-3 lg:hidden'>
                  <LogoMark className='size-10' />
                  <span className='text-xl font-extrabold'>HRIS</span>
               </div>
               <div className='mb-8 flex flex-col gap-1.5'>
                  <p className='eyebrow text-primary'>Welcome back</p>
                  <h1 className='text-3xl font-extrabold'>Sign in</h1>
                  <p className='text-sm text-muted-foreground'>Use the account HR gave you.</p>
               </div>
               <Suspense>
                  <SignInForm demoEnabled={demoEnabled()} />
               </Suspense>
            </div>
         </div>
      </section>
   );
}
