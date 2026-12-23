'use client';

import { Check, ChevronsUpDown, Globe, Search } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const ZONES: string[] = (() => {
   try {
      return Intl.supportedValuesOf('timeZone');
   } catch {
      return ['UTC'];
   }
})();

/** Current UTC offset of a zone, e.g. "GMT+6". */
function offsetOf(zone: string) {
   try {
      return (
         new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'shortOffset' })
            .formatToParts(new Date())
            .find((p) => p.type === 'timeZoneName')?.value ?? ''
      );
   } catch {
      return '';
   }
}

/** Searchable time-zone list (replaces a native <datalist>). */
export function TimezonePicker({
   value,
   onChange,
   id,
   invalid,
   className,
}: {
   value: string;
   onChange: (zone: string) => void;
   id?: string;
   invalid?: boolean;
   className?: string;
}) {
   const [open, setOpen] = useState(false);
   const [query, setQuery] = useState('');
   const search = useRef<HTMLInputElement>(null);
   const matches = useMemo(() => {
      const q = query.trim().toLowerCase().replaceAll(' ', '_');
      return (q ? ZONES.filter((z) => z.toLowerCase().includes(q)) : ZONES).slice(0, 200);
   }, [query]);
   return (
      <Popover
         open={open}
         onOpenChange={(o) => {
            setOpen(o);
            if (!o) setQuery('');
         }}
      >
         <PopoverTrigger
            render={
               <Button
                  id={id}
                  type='button'
                  variant='outline'
                  aria-invalid={invalid || undefined}
                  className={cn(
                     'h-9 w-full justify-start gap-2 rounded-lg border-input bg-card px-3 font-normal shadow-xs hover:bg-card aria-[invalid=true]:border-destructive',
                     !value && 'text-muted-foreground',
                     className,
                  )}
               />
            }
         >
            <Globe className='size-4 shrink-0 text-muted-foreground' />
            <span className='truncate'>{value || 'Choose a time zone'}</span>
            {value && <span className='text-xs text-muted-foreground'>{offsetOf(value)}</span>}
            <ChevronsUpDown className='ml-auto size-4 shrink-0 text-muted-foreground' />
         </PopoverTrigger>
         <PopoverContent align='start' initialFocus={search} className='w-(--anchor-width) min-w-72 p-0'>
            <div className='relative border-b p-2'>
               <Search className='pointer-events-none absolute top-1/2 left-4.5 size-4 -translate-y-1/2 text-muted-foreground' />
               <Input
                  ref={search}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Search, e.g. Dhaka or London'
                  aria-label='Search time zones'
                  className='h-8 border-0 pl-8 shadow-none focus-visible:ring-0'
               />
            </div>
            <ul className='max-h-64 overflow-y-auto p-1' aria-label='Time zones'>
               {matches.length === 0 && (
                  <li className='px-2 py-6 text-center text-sm text-muted-foreground'>
                     No time zone matches.
                  </li>
               )}
               {matches.map((z) => (
                  <li key={z}>
                     <button
                        type='button'
                        aria-pressed={z === value}
                        className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground'
                        onClick={() => {
                           onChange(z);
                           setOpen(false);
                        }}
                     >
                        <Check className={cn('size-4 shrink-0', z === value ? 'opacity-100' : 'opacity-0')} />
                        <span className='truncate'>{z.replaceAll('_', ' ')}</span>
                        <span className='ml-auto text-xs text-muted-foreground'>{offsetOf(z)}</span>
                     </button>
                  </li>
               ))}
            </ul>
         </PopoverContent>
      </Popover>
   );
}
