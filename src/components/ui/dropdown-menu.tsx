'use client';

/*
 * Dropdown menu built on Base UI Menu.
 *
 *   <DropdownMenu>
 *      <DropdownMenuTrigger render={<Button variant='outline' />}>Columns</DropdownMenuTrigger>
 *      <DropdownMenuContent align='end'>
 *         <DropdownMenuItem onClick={...}>Edit</DropdownMenuItem>
 *      </DropdownMenuContent>
 *   </DropdownMenu>
 *
 * Differences from Radix: items use `onClick` (not `onSelect`); `closeOnClick` controls
 * whether the menu closes (default true for items, false for checkbox items).
 */

import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { CheckIcon, ChevronRightIcon } from 'lucide-react';
import type * as React from 'react';

import { cn, type WithStringClassName } from '@/lib/utils';

const DropdownMenu = MenuPrimitive.Root;

const DropdownMenuTrigger = MenuPrimitive.Trigger;

const DropdownMenuPortal = MenuPrimitive.Portal;

const DropdownMenuSub = MenuPrimitive.SubmenuRoot;

const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

type PositionerProps = Pick<
   MenuPrimitive.Positioner.Props,
   'side' | 'sideOffset' | 'align' | 'alignOffset' | 'collisionPadding'
>;

type DropdownMenuContentProps = WithStringClassName<MenuPrimitive.Popup.Props> & PositionerProps;

const popupClassName =
   'z-50 min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg outline-hidden transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 max-h-(--available-height)';

function DropdownMenuContent({
   className,
   side = 'bottom',
   sideOffset = 4,
   align = 'start',
   alignOffset = 0,
   collisionPadding,
   ...props
}: DropdownMenuContentProps) {
   return (
      <MenuPrimitive.Portal>
         <MenuPrimitive.Positioner
            className='z-50 outline-hidden'
            side={side}
            sideOffset={sideOffset}
            align={align}
            alignOffset={alignOffset}
            {...(collisionPadding !== undefined ? { collisionPadding } : {})}
         >
            <MenuPrimitive.Popup
               data-slot='dropdown-menu-content'
               className={cn(popupClassName, className)}
               {...props}
            />
         </MenuPrimitive.Positioner>
      </MenuPrimitive.Portal>
   );
}

function DropdownMenuGroup({ className, ...props }: WithStringClassName<MenuPrimitive.Group.Props>) {
   return <MenuPrimitive.Group data-slot='dropdown-menu-group' className={cn(className)} {...props} />;
}

type DropdownMenuItemProps = WithStringClassName<MenuPrimitive.Item.Props> & {
   inset?: boolean | undefined;
   variant?: 'default' | 'destructive' | undefined;
};

const itemClassName =
   'relative flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden transition-colors select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0';

function DropdownMenuItem({ className, inset, variant = 'default', ...props }: DropdownMenuItemProps) {
   return (
      <MenuPrimitive.Item
         data-slot='dropdown-menu-item'
         data-variant={variant}
         className={cn(
            itemClassName,
            inset && 'pl-8',
            variant === 'destructive' &&
               'text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive',
            className,
         )}
         {...props}
      />
   );
}

function DropdownMenuCheckboxItem({
   className,
   children,
   ...props
}: WithStringClassName<MenuPrimitive.CheckboxItem.Props>) {
   return (
      <MenuPrimitive.CheckboxItem
         data-slot='dropdown-menu-checkbox-item'
         className={cn(itemClassName, 'py-1.5 pr-2 pl-8', className)}
         {...props}
      >
         <span className='absolute left-2 flex h-3.5 w-3.5 items-center justify-center'>
            <MenuPrimitive.CheckboxItemIndicator>
               <CheckIcon className='h-4 w-4' />
            </MenuPrimitive.CheckboxItemIndicator>
         </span>
         {children}
      </MenuPrimitive.CheckboxItem>
   );
}

function DropdownMenuRadioItem({
   className,
   children,
   ...props
}: WithStringClassName<MenuPrimitive.RadioItem.Props>) {
   return (
      <MenuPrimitive.RadioItem
         data-slot='dropdown-menu-radio-item'
         className={cn(itemClassName, 'py-1.5 pr-2 pl-8', className)}
         {...props}
      >
         <span className='absolute left-2 flex h-3.5 w-3.5 items-center justify-center'>
            <MenuPrimitive.RadioItemIndicator>
               <span className='block h-2 w-2 rounded-full bg-current' />
            </MenuPrimitive.RadioItemIndicator>
         </span>
         {children}
      </MenuPrimitive.RadioItem>
   );
}

/** Plain label row; works anywhere in the menu (no <DropdownMenuGroup> required). */
function DropdownMenuLabel({
   className,
   inset,
   ...props
}: React.ComponentProps<'div'> & { inset?: boolean | undefined }) {
   return (
      <div
         data-slot='dropdown-menu-label'
         className={cn('px-2 py-1.5 text-sm font-semibold', inset && 'pl-8', className)}
         {...props}
      />
   );
}

/** Accessible group label; must be rendered inside <DropdownMenuGroup> / <DropdownMenuRadioGroup>. */
function DropdownMenuGroupLabel({
   className,
   inset,
   ...props
}: WithStringClassName<MenuPrimitive.GroupLabel.Props> & { inset?: boolean | undefined }) {
   return (
      <MenuPrimitive.GroupLabel
         data-slot='dropdown-menu-group-label'
         className={cn('px-2 py-1.5 text-sm font-semibold', inset && 'pl-8', className)}
         {...props}
      />
   );
}

function DropdownMenuSeparator({ className, ...props }: WithStringClassName<MenuPrimitive.Separator.Props>) {
   return (
      <MenuPrimitive.Separator
         data-slot='dropdown-menu-separator'
         className={cn('-mx-1 my-1 h-px bg-border', className)}
         {...props}
      />
   );
}

function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
   return (
      <span
         data-slot='dropdown-menu-shortcut'
         className={cn('ml-auto text-xs tracking-widest opacity-60', className)}
         {...props}
      />
   );
}

function DropdownMenuSubTrigger({
   className,
   inset,
   children,
   ...props
}: WithStringClassName<MenuPrimitive.SubmenuTrigger.Props> & { inset?: boolean | undefined }) {
   return (
      <MenuPrimitive.SubmenuTrigger
         data-slot='dropdown-menu-sub-trigger'
         className={cn(itemClassName, 'data-popup-open:bg-muted', inset && 'pl-8', className)}
         {...props}
      >
         {children}
         <ChevronRightIcon className='ml-auto h-4 w-4' />
      </MenuPrimitive.SubmenuTrigger>
   );
}

function DropdownMenuSubContent({
   className,
   side = 'right',
   sideOffset = 0,
   align = 'start',
   alignOffset = -4,
   ...props
}: DropdownMenuContentProps) {
   return (
      <DropdownMenuContent
         className={className}
         side={side}
         sideOffset={sideOffset}
         align={align}
         alignOffset={alignOffset}
         {...props}
      />
   );
}

export {
   DropdownMenu,
   DropdownMenuCheckboxItem,
   DropdownMenuContent,
   DropdownMenuGroup,
   DropdownMenuGroupLabel,
   DropdownMenuItem,
   DropdownMenuLabel,
   DropdownMenuPortal,
   DropdownMenuRadioGroup,
   DropdownMenuRadioItem,
   DropdownMenuSeparator,
   DropdownMenuShortcut,
   DropdownMenuSub,
   DropdownMenuSubContent,
   DropdownMenuSubTrigger,
   DropdownMenuTrigger,
};
