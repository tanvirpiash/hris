'use client';

/*
 * Side sheet built on Base UI Dialog. Same composition rules as `dialog.tsx`:
 *   <SheetTrigger render={<Button />}>Add</SheetTrigger>
 */

import { Dialog as SheetPrimitive } from '@base-ui/react/dialog';
import { cva } from 'class-variance-authority';
import { XIcon } from 'lucide-react';
import type * as React from 'react';

import { cn, type WithStringClassName } from '@/lib/utils';

const Sheet = SheetPrimitive.Root;

const SheetTrigger = SheetPrimitive.Trigger;

const SheetClose = SheetPrimitive.Close;

const SheetPortal = SheetPrimitive.Portal;

function SheetOverlay({ className, ...props }: WithStringClassName<SheetPrimitive.Backdrop.Props>) {
   return (
      <SheetPrimitive.Backdrop
         data-slot='sheet-overlay'
         className={cn(
            'fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0',
            className,
         )}
         {...props}
      />
   );
}

const sheetVariants = cva(
   'fixed z-50 gap-4 bg-card text-card-foreground shadow-xl outline-hidden transition-transform duration-300 ease-in-out data-ending-style:duration-200',
   {
      variants: {
         side: {
            top: 'inset-x-0 top-0 border-b data-ending-style:-translate-y-full data-starting-style:-translate-y-full',
            bottom:
               'inset-x-0 bottom-0 border-t data-ending-style:translate-y-full data-starting-style:translate-y-full',
            left: 'inset-y-0 left-0 h-full w-3/4 border-r data-ending-style:-translate-x-full data-starting-style:-translate-x-full sm:max-w-sm',
            right: 'inset-y-0 right-0 h-full w-auto border-l data-ending-style:translate-x-full data-starting-style:translate-x-full',
         },
      },
      defaultVariants: {
         side: 'right',
      },
   },
);

type SheetSide = 'top' | 'right' | 'bottom' | 'left';

type SheetContentProps = WithStringClassName<SheetPrimitive.Popup.Props> & {
   /** Edge of the screen the sheet slides in from. @default 'right' */
   side?: SheetSide | undefined;
   /** Render a visible X close button. Off by default (the old sheet had no visible icon). */
   showCloseButton?: boolean | undefined;
};

function SheetContent({
   side = 'right',
   className,
   children,
   showCloseButton = false,
   ...props
}: SheetContentProps) {
   return (
      <SheetPortal>
         <SheetOverlay />
         <SheetPrimitive.Popup
            data-slot='sheet-content'
            data-side={side}
            className={cn(sheetVariants({ side }), className)}
            {...props}
         >
            {children}
            {showCloseButton && (
               <SheetPrimitive.Close className='absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none'>
                  <XIcon className='h-4 w-4' />
                  <span className='sr-only'>Close</span>
               </SheetPrimitive.Close>
            )}
         </SheetPrimitive.Popup>
      </SheetPortal>
   );
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='sheet-header'
         className={cn('flex flex-col space-y-2 text-center sm:text-left', className)}
         {...props}
      />
   );
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='sheet-footer'
         className={cn('flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2', className)}
         {...props}
      />
   );
}

function SheetTitle({ className, ...props }: WithStringClassName<SheetPrimitive.Title.Props>) {
   return (
      <SheetPrimitive.Title
         data-slot='sheet-title'
         className={cn('text-lg font-semibold text-foreground', className)}
         {...props}
      />
   );
}

function SheetDescription({ className, ...props }: WithStringClassName<SheetPrimitive.Description.Props>) {
   return (
      <SheetPrimitive.Description
         data-slot='sheet-description'
         className={cn('text-sm text-muted-foreground', className)}
         {...props}
      />
   );
}

export {
   Sheet,
   SheetClose,
   SheetContent,
   SheetDescription,
   SheetFooter,
   SheetHeader,
   SheetOverlay,
   SheetPortal,
   SheetTitle,
   SheetTrigger,
   type SheetSide,
};
