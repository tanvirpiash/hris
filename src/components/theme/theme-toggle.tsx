'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type Theme, useTheme } from './theme-provider';

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
   { value: 'light', label: 'Light', icon: Sun },
   { value: 'dark', label: 'Dark', icon: Moon },
   { value: 'system', label: 'System', icon: Monitor },
];

/** Segmented Light / Dark / System switch. */
export function ThemeToggle({
   className,
   tone = 'default',
}: {
   className?: string;
   tone?: 'default' | 'chrome';
}) {
   const { theme, setTheme } = useTheme();
   return (
      <fieldset
         className={cn(
            'inline-flex items-center gap-0.5 rounded-lg border p-0.5',
            tone === 'chrome' ? 'border-sidebar-border bg-sidebar-accent' : 'bg-muted',
            className,
         )}
      >
         <legend className='sr-only'>Theme</legend>
         {OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = theme === value;
            return (
               <button
                  key={value}
                  type='button'
                  aria-pressed={active}
                  aria-label={label}
                  title={label}
                  onClick={() => setTheme(value)}
                  className={cn(
                     'inline-flex size-7 items-center justify-center rounded-md transition-colors',
                     tone === 'chrome'
                        ? 'text-sidebar-muted-foreground hover:text-sidebar-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                     active && 'bg-card text-foreground shadow-sm hover:text-foreground',
                  )}
               >
                  <Icon className='size-3.5' />
               </button>
            );
         })}
      </fieldset>
   );
}
