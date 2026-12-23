'use client';

/*
 * Popover built on Base UI Popover. Compose the trigger with `render`:
 *   <PopoverTrigger render={<Button variant='outline' />}>Pick date</PopoverTrigger>
 */

import { Popover as PopoverPrimitive } from '@base-ui/react/popover';

import { cn, type WithStringClassName } from '@/lib/utils';

const Popover = PopoverPrimitive.Root;

const PopoverTrigger = PopoverPrimitive.Trigger;

const PopoverClose = PopoverPrimitive.Close;

type PopoverContentProps = WithStringClassName<PopoverPrimitive.Popup.Props> &
   Pick<PopoverPrimitive.Positioner.Props, 'side' | 'sideOffset' | 'align' | 'alignOffset'>;

function PopoverContent({
   className,
   side = 'bottom',
   sideOffset = 4,
   align = 'center',
   alignOffset = 0,
   ...props
}: PopoverContentProps) {
   return (
      <PopoverPrimitive.Portal>
         <PopoverPrimitive.Positioner
            className='z-50'
            side={side}
            sideOffset={sideOffset}
            align={align}
            alignOffset={alignOffset}
         >
            <PopoverPrimitive.Popup
               data-slot='popover-content'
               className={cn(
                  'z-50 w-72 origin-(--transform-origin) rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg outline-hidden transition-[scale,opacity] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
                  className,
               )}
               {...props}
            />
         </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
   );
}

export { Popover, PopoverClose, PopoverContent, PopoverTrigger };
