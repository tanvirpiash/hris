'use client';

import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type * as React from 'react';
import {
   type ChevronProps,
   type ClassNames,
   DayPicker,
   type DayPickerProps,
   type DropdownProps,
} from 'react-day-picker';

import { buttonVariants } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Tailwind class names for react-day-picker v9 (no stylesheet import needed). */
function calendarClassNames(classNames?: Partial<ClassNames>): Partial<ClassNames> {
   return {
      root: 'w-fit',
      months: 'relative flex flex-col gap-4 sm:flex-row',
      month: 'flex w-full flex-col gap-4',
      month_caption: 'flex h-7 items-center justify-center px-8',
      caption_label: 'text-sm font-medium select-none',
      dropdowns: 'flex items-center gap-1 text-sm font-medium',
      dropdown_root: 'relative rounded-md border border-border has-focus:ring-2 has-focus:ring-ring',
      dropdown: 'absolute inset-0 opacity-0',
      // The nav bar spans the caption: let clicks through to the month / year dropdowns.
      nav: 'pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between',
      button_previous: cn(
         buttonVariants({ variant: 'outline' }),
         'pointer-events-auto h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 aria-disabled:opacity-30',
      ),
      button_next: cn(
         buttonVariants({ variant: 'outline' }),
         'pointer-events-auto h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 aria-disabled:opacity-30',
      ),
      month_grid: 'w-full border-collapse',
      weekdays: 'flex',
      weekday: 'w-9 rounded-md text-[0.8rem] font-normal text-muted-foreground select-none',
      week: 'mt-2 flex w-full',
      week_number: 'w-9 text-[0.8rem] text-muted-foreground select-none',
      day: 'relative h-9 w-9 p-0 text-center text-sm focus-within:relative focus-within:z-20',
      day_button: cn(buttonVariants({ variant: 'ghost' }), 'h-9 w-9 p-0 font-normal'),
      range_start: 'rounded-l-md',
      range_end: 'rounded-r-md',
      range_middle: '[&>button]:bg-muted [&>button]:text-foreground',
      selected:
         '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground [&>button]:focus:bg-primary [&>button]:focus:text-primary-foreground',
      today: 'not-aria-selected:[&>button]:bg-muted not-aria-selected:[&>button]:text-foreground',
      outside:
         'text-muted-foreground opacity-50 aria-selected:bg-muted/50 aria-selected:text-muted-foreground aria-selected:opacity-30',
      disabled: 'text-muted-foreground opacity-50',
      hidden: 'invisible',
      ...classNames,
   };
}

function CalendarChevron({ orientation, className }: ChevronProps) {
   const Icon =
      orientation === 'left' ? ChevronLeftIcon : orientation === 'right' ? ChevronRightIcon : ChevronDownIcon;
   return <Icon className={cn('h-4 w-4', className)} />;
}

/**
 * Month / year dropdowns for `captionLayout='dropdown'`, drawn with the app's Select instead of
 * react-day-picker's default (a native <select> under a transparent overlay).
 */
function CalendarDropdown({
   options = [],
   value,
   onChange,
   'aria-label': ariaLabel,
   disabled,
}: DropdownProps) {
   const items = options.map((o) => ({ value: String(o.value), label: o.label }));
   return (
      <Select
         value={value === undefined ? '' : String(value)}
         items={items}
         onValueChange={(v) =>
            // DayPicker's handler only reads `event.target.value`.
            onChange?.({ target: { value: v } } as unknown as React.ChangeEvent<HTMLSelectElement>)
         }
      >
         <SelectTrigger
            aria-label={ariaLabel}
            disabled={disabled}
            className='h-7 w-auto gap-1 px-2 text-sm font-medium'
         >
            <SelectValue />
         </SelectTrigger>
         <SelectContent className='max-h-64'>
            {options.map((o) => (
               <SelectItem key={o.value} value={String(o.value)} disabled={o.disabled}>
                  {o.label}
               </SelectItem>
            ))}
         </SelectContent>
      </Select>
   );
}

const calendarComponents = {
   Chevron: CalendarChevron,
   Dropdown: CalendarDropdown,
} satisfies DayPickerProps['components'];

type CalendarProps = DayPickerProps;

/**
 * react-day-picker v10 (same API as v9). v8 props changed: `fromDate`/`toDate` -> `startMonth`/`endMonth`
 * (plus `disabled={{ before: date }}`), `initialFocus` -> `autoFocus`.
 */
function Calendar({ className, classNames, showOutsideDays = true, components, ...props }: CalendarProps) {
   return (
      <DayPicker
         showOutsideDays={showOutsideDays}
         className={cn('p-3', className)}
         classNames={calendarClassNames(classNames)}
         components={{ ...calendarComponents, ...components }}
         {...props}
      />
   );
}

export { Calendar, calendarClassNames, calendarComponents, type CalendarProps };
