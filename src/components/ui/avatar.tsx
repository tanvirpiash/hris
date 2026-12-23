'use client';

import { Avatar as AvatarPrimitive } from '@base-ui/react/avatar';

import { cn, type WithStringClassName } from '@/lib/utils';

function Avatar({ className, ...props }: WithStringClassName<AvatarPrimitive.Root.Props>) {
   return (
      <AvatarPrimitive.Root
         data-slot='avatar'
         className={cn('relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full', className)}
         {...props}
      />
   );
}

function AvatarImage({ className, ...props }: WithStringClassName<AvatarPrimitive.Image.Props>) {
   return (
      <AvatarPrimitive.Image
         data-slot='avatar-image'
         className={cn('aspect-square h-full w-full object-cover', className)}
         {...props}
      />
   );
}

function AvatarFallback({ className, ...props }: WithStringClassName<AvatarPrimitive.Fallback.Props>) {
   return (
      <AvatarPrimitive.Fallback
         data-slot='avatar-fallback'
         className={cn('flex h-full w-full items-center justify-center rounded-full bg-muted', className)}
         {...props}
      />
   );
}

export { Avatar, AvatarFallback, AvatarImage };
