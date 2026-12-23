'use client';

/*
 * Base UI Select with a string-only, Radix-like API.
 *
 *   <Select value={v} onValueChange={setV} items={[{ value: 'a', label: 'Apple' }]}>
 *      <SelectTrigger><SelectValue placeholder='Pick one' /></SelectTrigger>
 *      <SelectContent>
 *         <SelectItem value='a'>Apple</SelectItem>
 *      </SelectContent>
 *   </Select>
 *
 * IMPORTANT: Base UI's trigger renders the *raw value* unless it knows the labels up
 * front (items are only mounted while the popup is open). Pass `items` to <Select>
 * (an array of `{ value, label }` or a `{ [value]: label }` record) so <SelectValue>
 * shows the label. Alternatively give <SelectValue> a function child: `{(v) => label(v)}`.
 *
 * Empty string means "no selection" (placeholder is shown); `onValueChange` receives ''
 * when the selection is cleared.
 */

import { Select as SelectPrimitive } from '@base-ui/react/select';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import type * as React from 'react';

import { cn, type WithStringClassName } from '@/lib/utils';

type SelectItemDef = { value: string; label: React.ReactNode };

type SelectProps = Omit<
   SelectPrimitive.Root.Props<string, false>,
   'value' | 'defaultValue' | 'onValueChange' | 'items' | 'multiple'
> & {
   value?: string | undefined;
   defaultValue?: string | undefined;
   onValueChange?: ((value: string) => void) | undefined;
   /** Value -> label lookup used by <SelectValue> to render the selected label. */
   items?: readonly SelectItemDef[] | Record<string, React.ReactNode> | undefined;
};

function Select({ value, defaultValue, onValueChange, items, ...props }: SelectProps) {
   const controlled = value !== undefined;
   return (
      <SelectPrimitive.Root<string, false>
         {...props}
         items={items as SelectPrimitive.Root.Props<string, false>['items']}
         {...(controlled
            ? { value: value === '' ? null : value }
            : { defaultValue: defaultValue === undefined || defaultValue === '' ? null : defaultValue })}
         onValueChange={(next) => onValueChange?.(next ?? '')}
      />
   );
}

function SelectGroup({ className, ...props }: WithStringClassName<SelectPrimitive.Group.Props>) {
   return <SelectPrimitive.Group data-slot='select-group' className={cn(className)} {...props} />;
}

type SelectValueProps = WithStringClassName<SelectPrimitive.Value.Props>;

/** Shows the selected item's label (needs `items` on <Select>), or `placeholder`. */
function SelectValue({ className, ...props }: SelectValueProps) {
   return (
      <SelectPrimitive.Value
         data-slot='select-value'
         className={cn('line-clamp-1 text-left data-placeholder:text-muted-foreground', className)}
         {...props}
      />
   );
}

function SelectTrigger({
   className,
   children,
   ...props
}: WithStringClassName<SelectPrimitive.Trigger.Props>) {
   return (
      <SelectPrimitive.Trigger
         data-slot='select-trigger'
         className={cn(
            'flex h-9 items-center justify-between gap-2 px-3 py-1 whitespace-nowrap w-full min-w-0 rounded-lg border border-input bg-card text-sm text-foreground shadow-xs transition-[color,box-shadow] placeholder:text-muted-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-destructive/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-placeholder:text-muted-foreground data-popup-open:border-ring [&>span]:truncate',
            className,
         )}
         {...props}
      >
         {children}
         <SelectPrimitive.Icon className='flex shrink-0'>
            <ChevronDownIcon className='size-4 text-muted-foreground' />
         </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
   );
}

type SelectContentProps = WithStringClassName<SelectPrimitive.Popup.Props> &
   Pick<
      SelectPrimitive.Positioner.Props,
      'side' | 'sideOffset' | 'align' | 'alignOffset' | 'alignItemWithTrigger'
   >;

/**
 * Popup + positioner. Defaults to a dropdown below the trigger
 * (`alignItemWithTrigger={false}`, like Radix `position="popper"`).
 */
function SelectContent({
   className,
   children,
   side = 'bottom',
   sideOffset = 4,
   align = 'start',
   alignOffset = 0,
   alignItemWithTrigger = false,
   ...props
}: SelectContentProps) {
   return (
      <SelectPrimitive.Portal>
         <SelectPrimitive.Positioner
            side={side}
            sideOffset={sideOffset}
            align={align}
            alignOffset={alignOffset}
            alignItemWithTrigger={alignItemWithTrigger}
            className='z-50 outline-hidden'
         >
            <SelectPrimitive.Popup
               data-slot='select-content'
               className={cn(
                  'relative max-h-96 min-w-[max(8rem,var(--anchor-width))] origin-(--transform-origin) overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-lg outline-hidden transition-[scale,opacity] duration-100 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0',
                  className,
               )}
               {...props}
            >
               <SelectPrimitive.ScrollUpArrow className='top-0 z-10 flex h-6 w-full cursor-default items-center justify-center bg-popover'>
                  <ChevronUpIcon className='h-4 w-4' />
               </SelectPrimitive.ScrollUpArrow>
               <SelectPrimitive.List className='relative max-h-[min(24rem,var(--available-height))] scroll-py-6 overflow-y-auto p-1'>
                  {children}
               </SelectPrimitive.List>
               <SelectPrimitive.ScrollDownArrow className='bottom-0 z-10 flex h-6 w-full cursor-default items-center justify-center bg-popover'>
                  <ChevronDownIcon className='h-4 w-4' />
               </SelectPrimitive.ScrollDownArrow>
            </SelectPrimitive.Popup>
         </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
   );
}

/** Plain label row; works anywhere in <SelectContent> (no <SelectGroup> required). */
function SelectLabel({ className, ...props }: React.ComponentProps<'div'>) {
   return (
      <div
         data-slot='select-label'
         className={cn('py-1.5 pr-2 pl-8 text-sm font-semibold', className)}
         {...props}
      />
   );
}

/** Accessible group label; must be rendered inside <SelectGroup>. */
function SelectGroupLabel({ className, ...props }: WithStringClassName<SelectPrimitive.GroupLabel.Props>) {
   return (
      <SelectPrimitive.GroupLabel
         data-slot='select-group-label'
         className={cn('py-1.5 pr-2 pl-8 text-sm font-semibold', className)}
         {...props}
      />
   );
}

type SelectItemProps = Omit<WithStringClassName<SelectPrimitive.Item.Props>, 'value'> & {
   value: string;
};

function SelectItem({ className, children, ...props }: SelectItemProps) {
   return (
      <SelectPrimitive.Item
         data-slot='select-item'
         className={cn(
            'relative flex w-full cursor-default items-center justify-start rounded-md py-1.5 pr-2 pl-8 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground',
            className,
         )}
         {...props}
      >
         <span className='absolute left-2 flex h-3.5 w-3.5 items-center justify-center'>
            <SelectPrimitive.ItemIndicator>
               <CheckIcon className='h-4 w-4' />
            </SelectPrimitive.ItemIndicator>
         </span>
         <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      </SelectPrimitive.Item>
   );
}

function SelectSeparator({ className, ...props }: WithStringClassName<SelectPrimitive.Separator.Props>) {
   return (
      <SelectPrimitive.Separator
         data-slot='select-separator'
         className={cn('-mx-1 my-1 h-px bg-border', className)}
         {...props}
      />
   );
}

export {
   Select,
   SelectContent,
   SelectGroup,
   SelectGroupLabel,
   SelectItem,
   SelectLabel,
   SelectSeparator,
   SelectTrigger,
   SelectValue,
   type SelectItemDef,
   type SelectProps,
};
