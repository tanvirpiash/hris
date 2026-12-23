'use client';

/*
 * Date, month and time pickers built on shadcn's Calendar, Popover and Select: no native
 * <input type="date|month|time">. Values are plain strings so they drop into existing state:
 *
 *   <DatePicker value='2026-12-23' onChange={setDate} />   // 'YYYY-MM-DD' or ''
 *   <MonthPicker value='2026-12' onChange={setMonth} />     // 'YYYY-MM' or ''
 *   <TimePicker value='09:30' onChange={setTime} />         // 'HH:MM' or ''
 *
 * `min` / `max` use the same formats. Dates are calendar dates (no time zone involved).
 */

import { CalendarIcon, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' → local Date at midnight (no UTC shift). */
export function parseIsoDate(iso: string | null | undefined) {
   if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
   const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
   return new Date(y, m - 1, d);
}
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const dateText = (d: Date) =>
   d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const MONTHS = Array.from({ length: 12 }, (_, i) =>
   // en-US: three-letter names throughout (en-GB writes "Sept").
   new Date(2000, i, 1).toLocaleDateString('en-US', { month: 'short' }),
);
const monthText = (ym: string) => {
   const [y, m] = ym.split('-').map(Number) as [number, number];
   return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
};

/** Shared trigger: looks like an Input, opens the popover. */
const triggerClass =
   'h-9 w-full min-w-0 justify-start gap-2 rounded-lg border-input bg-card px-3 text-sm font-normal shadow-xs hover:bg-card aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-3 aria-[invalid=true]:ring-destructive/20 data-popup-open:border-ring';

type BaseProps = {
   id?: string;
   placeholder?: string;
   disabled?: boolean;
   invalid?: boolean;
   className?: string;
   'aria-label'?: string;
   /** Show an × to clear the value (sets ''). */
   clearable?: boolean;
   onBlur?: () => void;
};

function ClearButton({ onClear, label }: { onClear: () => void; label: string }) {
   return (
      <span
         role='button'
         tabIndex={0}
         aria-label={`Clear ${label}`}
         className='ml-auto -mr-1 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground'
         onClick={(e) => {
            e.stopPropagation();
            onClear();
         }}
         onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
               e.preventDefault();
               e.stopPropagation();
               onClear();
            }
         }}
      >
         <X className='size-3.5' />
      </span>
   );
}

/* ------------------------------------------------------------------------------------------- */

export function DatePicker({
   value,
   onChange,
   min,
   max,
   placeholder = 'Pick a date',
   /** Month and year dropdowns in the header: for dates far away (birthdays, joining dates). */
   dropdowns = false,
   id,
   disabled,
   invalid,
   className,
   clearable,
   onBlur,
   'aria-label': ariaLabel,
}: BaseProps & {
   value: string;
   onChange: (value: string) => void;
   min?: string;
   max?: string;
   dropdowns?: boolean;
}) {
   const [open, setOpen] = useState(false);
   const selected = parseIsoDate(value);
   const minDate = parseIsoDate(min);
   const maxDate = parseIsoDate(max);
   const [thisYear] = useState(() => new Date().getFullYear());
   return (
      <Popover
         open={open}
         onOpenChange={(o) => {
            setOpen(o);
            if (!o) onBlur?.();
         }}
      >
         <PopoverTrigger
            render={
               <Button
                  id={id}
                  type='button'
                  variant='outline'
                  disabled={disabled}
                  aria-invalid={invalid || undefined}
                  aria-label={ariaLabel}
                  className={cn(triggerClass, !selected && 'text-muted-foreground', className)}
               />
            }
         >
            <CalendarIcon className='size-4 shrink-0 text-muted-foreground' />
            <span className='truncate'>{selected ? dateText(selected) : placeholder}</span>
            {clearable && selected && !disabled && <ClearButton label='date' onClear={() => onChange('')} />}
         </PopoverTrigger>
         <PopoverContent align='start' className='w-auto p-0'>
            <Calendar
               mode='single'
               selected={selected}
               defaultMonth={selected ?? maxDate ?? minDate}
               onSelect={(d) => {
                  if (d) onChange(toIsoDate(d));
                  setOpen(false);
               }}
               disabled={[
                  ...(minDate ? [{ before: minDate }] : []),
                  ...(maxDate ? [{ after: maxDate }] : []),
               ]}
               {...(dropdowns
                  ? {
                       captionLayout: 'dropdown' as const,
                       startMonth: minDate ?? new Date(thisYear - 80, 0, 1),
                       endMonth: maxDate ?? new Date(thisYear + 5, 11, 1),
                    }
                  : { startMonth: minDate, endMonth: maxDate })}
            />
         </PopoverContent>
      </Popover>
   );
}

/* ------------------------------------------------------------------------------------------- */

export function MonthPicker({
   value,
   onChange,
   min,
   max,
   placeholder = 'Pick a month',
   id,
   disabled,
   invalid,
   className,
   clearable,
   onBlur,
   'aria-label': ariaLabel,
}: BaseProps & {
   value: string;
   onChange: (value: string) => void;
   min?: string;
   max?: string;
}) {
   const [open, setOpen] = useState(false);
   const valid = /^\d{4}-\d{2}$/.test(value);
   const [year, setYear] = useState(
      () => Number((valid ? value : (max ?? min ?? '')).slice(0, 4)) || new Date().getFullYear(),
   );
   const minYear = min ? Number(min.slice(0, 4)) : -Infinity;
   const maxYear = max ? Number(max.slice(0, 4)) : Infinity;
   return (
      <Popover
         open={open}
         onOpenChange={(o) => {
            setOpen(o);
            // Reopening starts at the chosen month's year.
            if (o && valid) setYear(Number(value.slice(0, 4)));
            if (!o) onBlur?.();
         }}
      >
         <PopoverTrigger
            render={
               <Button
                  id={id}
                  type='button'
                  variant='outline'
                  disabled={disabled}
                  aria-invalid={invalid || undefined}
                  aria-label={ariaLabel}
                  className={cn(triggerClass, !valid && 'text-muted-foreground', className)}
               />
            }
         >
            <CalendarIcon className='size-4 shrink-0 text-muted-foreground' />
            <span className='truncate'>{valid ? monthText(value) : placeholder}</span>
            {clearable && valid && !disabled && <ClearButton label='month' onClear={() => onChange('')} />}
         </PopoverTrigger>
         <PopoverContent align='start' className='w-64 p-3'>
            <div className='mb-2 flex items-center justify-between'>
               <Button
                  type='button'
                  variant='outline'
                  size='icon-sm'
                  className='size-7'
                  aria-label='Previous year'
                  disabled={year - 1 < minYear}
                  onClick={() => setYear(year - 1)}
               >
                  <ChevronLeft className='size-4' />
               </Button>
               <span className='text-sm font-medium tabular-nums'>{year}</span>
               <Button
                  type='button'
                  variant='outline'
                  size='icon-sm'
                  className='size-7'
                  aria-label='Next year'
                  disabled={year + 1 > maxYear}
                  onClick={() => setYear(year + 1)}
               >
                  <ChevronRight className='size-4' />
               </Button>
            </div>
            <div className='grid grid-cols-3 gap-1'>
               {MONTHS.map((name, i) => {
                  const ym = `${year}-${pad(i + 1)}`;
                  const off = (min !== undefined && ym < min) || (max !== undefined && ym > max);
                  const isSelected = ym === value;
                  return (
                     <Button
                        key={ym}
                        type='button'
                        variant={isSelected ? 'default' : 'ghost'}
                        size='sm'
                        disabled={off}
                        aria-pressed={isSelected}
                        className='h-9 font-normal'
                        onClick={() => {
                           onChange(ym);
                           setOpen(false);
                        }}
                     >
                        {name}
                     </Button>
                  );
               })}
            </div>
         </PopoverContent>
      </Popover>
   );
}

/* ------------------------------------------------------------------------------------------- */

const HOURS = Array.from({ length: 24 }, (_, h) => pad(h));

/** Hour and minute selects (24-hour). `step` is the minute step (default 5). */
export function TimePicker({
   value,
   onChange,
   step = 5,
   id,
   disabled,
   invalid,
   className,
   'aria-label': ariaLabel,
}: Omit<BaseProps, 'clearable' | 'placeholder' | 'onBlur'> & {
   value: string;
   onChange: (value: string) => void;
   step?: number;
}) {
   const [h = '', m = ''] = /^\d{2}:\d{2}$/.test(value) ? value.split(':') : [];
   // Keep an off-step minute (e.g. 08:43 from a check-in) selectable.
   const minutes = [
      ...new Set([
         ...Array.from({ length: Math.ceil(60 / step) }, (_, i) => pad(i * step)),
         ...(m ? [m] : []),
      ]),
   ].toSorted();
   const set = (hour: string, minute: string) => onChange(`${hour || '00'}:${minute || '00'}`);
   const label = ariaLabel ?? 'Time';
   return (
      <div
         className={cn(
            'flex h-9 w-full min-w-0 items-center gap-1 rounded-lg border border-input bg-card pl-3 shadow-xs',
            invalid && 'border-destructive ring-3 ring-destructive/20',
            disabled && 'opacity-50',
            className,
         )}
         role='group'
         aria-label={label}
      >
         <Clock className='size-4 shrink-0 text-muted-foreground' />
         <Select
            value={h}
            items={HOURS.map((x) => ({ value: x, label: x }))}
            onValueChange={(v) => set(v, m)}
         >
            <SelectTrigger
               id={id}
               aria-label={`${label}: hour`}
               disabled={disabled}
               className='h-8 w-auto gap-1 border-0 bg-transparent px-1.5 shadow-none tabular-nums focus-visible:ring-2'
            >
               <SelectValue placeholder='--' />
            </SelectTrigger>
            <SelectContent className='max-h-64'>
               {HOURS.map((x) => (
                  <SelectItem key={x} value={x}>
                     {x}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
         <span className='text-muted-foreground'>:</span>
         <Select
            value={m}
            items={minutes.map((x) => ({ value: x, label: x }))}
            onValueChange={(v) => set(h, v)}
         >
            <SelectTrigger
               aria-label={`${label}: minute`}
               disabled={disabled}
               className='h-8 w-auto gap-1 border-0 bg-transparent px-1.5 shadow-none tabular-nums focus-visible:ring-2'
            >
               <SelectValue placeholder='--' />
            </SelectTrigger>
            <SelectContent className='max-h-64'>
               {minutes.map((x) => (
                  <SelectItem key={x} value={x}>
                     {x}
                  </SelectItem>
               ))}
            </SelectContent>
         </Select>
      </div>
   );
}
