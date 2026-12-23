'use client';

import { ExternalLink, Mail, Network } from 'lucide-react';
import Link from 'next/link';
import { PersonAvatar } from '@/components/people/person-avatar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DEPARTMENTS, label } from '@/lib/options';
import { cn } from '@/lib/utils';

export type PersonSummary = {
   id: number;
   name: string;
   designation: string | null;
   department: string;
   officialEmail: string;
   photoUrl: string | null;
};

/**
 * A colleague you can click: opens a small card with their work details and where to go next
 * (the org chart for everyone; the full profile for HR, the only ones who may open it).
 */
export function PersonCard({
   person,
   isHr,
   className,
   children,
}: {
   person: PersonSummary;
   isHr: boolean;
   className?: string;
   /** What's shown in the trigger (avatar, name, …). */
   children: React.ReactNode;
}) {
   return (
      <Popover>
         <PopoverTrigger
            render={
               <button
                  type='button'
                  aria-label={`${person.name}, ${person.designation ?? ''}: show details`}
                  className={cn(
                     'rounded-xl text-left transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/30 data-popup-open:bg-accent',
                     className,
                  )}
               />
            }
         >
            {children}
         </PopoverTrigger>
         <PopoverContent align='start' className='w-72 p-0'>
            <div className='flex items-center gap-3 border-b p-4'>
               <PersonAvatar name={person.name} photoUrl={person.photoUrl} className='size-12' />
               <div className='min-w-0'>
                  <p className='truncate font-semibold'>{person.name}</p>
                  <p className='truncate text-sm text-muted-foreground'>{person.designation ?? '—'}</p>
                  <p className='truncate text-xs text-muted-foreground'>
                     {label(DEPARTMENTS, person.department)}
                  </p>
               </div>
            </div>
            <div className='flex flex-col gap-1 p-2'>
               <a
                  href={`mailto:${person.officialEmail}`}
                  className='flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-accent'
               >
                  <Mail className='size-4 shrink-0 text-muted-foreground' />
                  <span className='truncate'>{person.officialEmail}</span>
               </a>
               <Link
                  href={`/org-chart?focus=${person.id}`}
                  className='flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm hover:bg-accent'
               >
                  <Network className='size-4 shrink-0 text-muted-foreground' />
                  See in org chart
               </Link>
            </div>
            {isHr && (
               <div className='border-t p-2'>
                  <Button
                     variant='ghost'
                     className='w-full justify-start gap-2.5 px-2.5 font-normal'
                     render={<Link href={`/employees/${person.id}`} />}
                     nativeButton={false}
                  >
                     <ExternalLink className='size-4 text-muted-foreground' />
                     Open full profile
                  </Button>
               </div>
            )}
         </PopoverContent>
      </Popover>
   );
}
