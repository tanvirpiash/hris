'use client';

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { CheckIcon, MinusIcon } from 'lucide-react';

import { cn, type WithStringClassName } from '@/lib/utils';

type CheckboxProps = WithStringClassName<CheckboxPrimitive.Root.Props>;

/**
 * Base UI Checkbox. Props: `checked`, `defaultChecked`,
 * `onCheckedChange(checked: boolean, eventDetails)`, `indeterminate`, `disabled`, `name`.
 * Unlike Radix, `checked` is boolean only: pass `indeterminate` separately instead of
 * `checked='indeterminate'`. Renders a `<span role="checkbox">` plus a hidden input.
 */
function Checkbox({ className, ...props }: CheckboxProps) {
   return (
      <CheckboxPrimitive.Root
         data-slot='checkbox'
         className={cn(
            'peer flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input bg-card shadow-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground aria-[invalid=true]:border-destructive',
            className,
         )}
         {...props}
      >
         <CheckboxPrimitive.Indicator
            data-slot='checkbox-indicator'
            className='flex items-center justify-center text-current'
            render={(indicatorProps, state) => (
               <span {...indicatorProps}>
                  {state.indeterminate ? (
                     <MinusIcon className='h-3.5 w-3.5' />
                  ) : (
                     <CheckIcon className='h-3.5 w-3.5' />
                  )}
               </span>
            )}
         />
      </CheckboxPrimitive.Root>
   );
}

export { Checkbox, type CheckboxProps };
