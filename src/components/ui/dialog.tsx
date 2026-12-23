'use client';

/*
 * Dialog built on Base UI Dialog (https://base-ui.com/react/components/dialog).
 *
 * Composition: Base UI has no `asChild`. Triggers and close buttons accept a `render` prop
 * instead; the trigger's props/handlers are merged onto the rendered element:
 *
 *   <DialogTrigger render={<Button variant='outline' />}>Open</DialogTrigger>
 *   <DialogClose render={<Button variant='ghost' />}>Cancel</DialogClose>
 *
 * The rendered component must forward `ref` and spread the props it receives (our `Button`
 * does). If the rendered element is not a native <button>, also pass `nativeButton={false}`.
 *
 * Controlled usage is the same as Radix: `<Dialog open={open} onOpenChange={setOpen}>`.
 * `onOpenChange` receives `(open, eventDetails)`.
 */

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { XIcon } from 'lucide-react';
import type * as React from 'react';

import { cn, type WithStringClassName } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

function DialogOverlay({ className, ...props }: WithStringClassName<DialogPrimitive.Backdrop.Props>) {
   return (
      <DialogPrimitive.Backdrop
         data-slot='dialog-overlay'
         className={cn(
            'fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0',
            className,
         )}
         {...props}
      />
   );
}

type DialogContentProps = WithStringClassName<DialogPrimitive.Popup.Props> & {
   /** Render the X close button in the top-right corner. @default true */
   showCloseButton?: boolean | undefined;
};

function DialogContent({ className, children, showCloseButton = true, ...props }: DialogContentProps) {
   return (
      <DialogPortal>
         <DialogOverlay />
         <DialogPrimitive.Popup
            data-slot='dialog-content'
            className={cn(
               'fixed top-1/2 left-1/2 z-50 grid w-full max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border bg-card p-6 text-card-foreground shadow-xl outline-hidden transition-[scale,opacity] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 sm:rounded-lg',
               className,
            )}
            {...props}
         >
            {children}
            {showCloseButton && (
               <DialogPrimitive.Close className='absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none'>
                  <XIcon className='h-4 w-4' />
                  <span className='sr-only'>Close</span>
               </DialogPrimitive.Close>
            )}
         </DialogPrimitive.Popup>
      </DialogPortal>
   );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='dialog-header'
         className={cn('flex flex-col space-y-1.5 text-center sm:text-left', className)}
         {...props}
      />
   );
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='dialog-footer'
         className={cn('flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2', className)}
         {...props}
      />
   );
}

function DialogTitle({ className, ...props }: WithStringClassName<DialogPrimitive.Title.Props>) {
   return (
      <DialogPrimitive.Title
         data-slot='dialog-title'
         className={cn('text-lg leading-none font-semibold tracking-tight', className)}
         {...props}
      />
   );
}

function DialogDescription({ className, ...props }: WithStringClassName<DialogPrimitive.Description.Props>) {
   return (
      <DialogPrimitive.Description
         data-slot='dialog-description'
         className={cn('text-sm text-muted-foreground', className)}
         {...props}
      />
   );
}

export {
   Dialog,
   DialogClose,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogOverlay,
   DialogPortal,
   DialogTitle,
   DialogTrigger,
};
