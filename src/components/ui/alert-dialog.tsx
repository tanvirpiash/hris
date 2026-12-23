'use client';

/*
 * Built on Base UI AlertDialog. Composition via `render` (see dialog.tsx):
 *   <AlertDialogTrigger render={<Button variant='destructive' />}>Delete</AlertDialogTrigger>
 *
 * `AlertDialogAction` and `AlertDialogCancel` both close the dialog on click (like Radix).
 * If the action must keep the dialog open (e.g. while a mutation runs), render a plain
 * `<Button>` and control `open` yourself.
 */

import { AlertDialog as AlertDialogPrimitive } from '@base-ui/react/alert-dialog';
import type { VariantProps } from 'class-variance-authority';
import type * as React from 'react';

import { buttonVariants } from '@/components/ui/button';
import { cn, type WithStringClassName } from '@/lib/utils';

const AlertDialog = AlertDialogPrimitive.Root;

const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

const AlertDialogPortal = AlertDialogPrimitive.Portal;

function AlertDialogOverlay({
   className,
   ...props
}: WithStringClassName<AlertDialogPrimitive.Backdrop.Props>) {
   return (
      <AlertDialogPrimitive.Backdrop
         data-slot='alert-dialog-overlay'
         className={cn(
            'fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0',
            className,
         )}
         {...props}
      />
   );
}

function AlertDialogContent({ className, ...props }: WithStringClassName<AlertDialogPrimitive.Popup.Props>) {
   return (
      <AlertDialogPortal>
         <AlertDialogOverlay />
         <AlertDialogPrimitive.Popup
            data-slot='alert-dialog-content'
            className={cn(
               'fixed top-1/2 left-1/2 z-50 grid w-full max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border bg-card p-6 text-card-foreground shadow-xl outline-hidden transition-[scale,opacity] duration-200 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 sm:rounded-lg',
               className,
            )}
            {...props}
         />
      </AlertDialogPortal>
   );
}

function AlertDialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='alert-dialog-header'
         className={cn('flex flex-col space-y-2 text-center sm:text-left', className)}
         {...props}
      />
   );
}

function AlertDialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='alert-dialog-footer'
         className={cn('flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2', className)}
         {...props}
      />
   );
}

function AlertDialogTitle({ className, ...props }: WithStringClassName<AlertDialogPrimitive.Title.Props>) {
   return (
      <AlertDialogPrimitive.Title
         data-slot='alert-dialog-title'
         className={cn('text-lg font-semibold', className)}
         {...props}
      />
   );
}

function AlertDialogDescription({
   className,
   ...props
}: WithStringClassName<AlertDialogPrimitive.Description.Props>) {
   return (
      <AlertDialogPrimitive.Description
         data-slot='alert-dialog-description'
         className={cn('text-sm text-muted-foreground', className)}
         {...props}
      />
   );
}

type AlertDialogButtonProps = WithStringClassName<AlertDialogPrimitive.Close.Props> &
   VariantProps<typeof buttonVariants>;

function AlertDialogAction({ className, variant, size, ...props }: AlertDialogButtonProps) {
   return (
      <AlertDialogPrimitive.Close
         data-slot='alert-dialog-action'
         className={cn(buttonVariants({ variant, size }), className)}
         {...props}
      />
   );
}

function AlertDialogCancel({ className, variant = 'outline', size, ...props }: AlertDialogButtonProps) {
   return (
      <AlertDialogPrimitive.Close
         data-slot='alert-dialog-cancel'
         className={cn(buttonVariants({ variant, size }), 'mt-2 sm:mt-0', className)}
         {...props}
      />
   );
}

export {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogOverlay,
   AlertDialogPortal,
   AlertDialogTitle,
   AlertDialogTrigger,
};
