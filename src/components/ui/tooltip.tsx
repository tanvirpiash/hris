'use client';

/*
 * Tooltip built on Base UI Tooltip. Hover delay lives on the trigger (`delay`, default
 * 600ms) or on <TooltipProvider delay={...}>. Compose with `render`:
 *   <TooltipTrigger render={<Button size='icon' variant='ghost' />}><InfoIcon /></TooltipTrigger>
 */

import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';

import { cn, type WithStringClassName } from '@/lib/utils';

const TooltipProvider = TooltipPrimitive.Provider;

const Tooltip = TooltipPrimitive.Root;

const TooltipTrigger = TooltipPrimitive.Trigger;

type TooltipContentProps = WithStringClassName<TooltipPrimitive.Popup.Props> &
   Pick<TooltipPrimitive.Positioner.Props, 'side' | 'sideOffset' | 'align' | 'alignOffset'>;

function TooltipContent({
   className,
   side = 'top',
   sideOffset = 4,
   align = 'center',
   alignOffset = 0,
   ...props
}: TooltipContentProps) {
   return (
      <TooltipPrimitive.Portal>
         <TooltipPrimitive.Positioner
            className='z-50'
            side={side}
            sideOffset={sideOffset}
            align={align}
            alignOffset={alignOffset}
         >
            <TooltipPrimitive.Popup
               data-slot='tooltip-content'
               className={cn(
                  'z-50 origin-(--transform-origin) overflow-hidden rounded-md bg-foreground px-2.5 py-1 text-xs text-background shadow-md transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:scale-95 data-starting-style:opacity-0',
                  className,
               )}
               {...props}
            />
         </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
   );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
