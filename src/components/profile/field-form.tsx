'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, type FieldValues, useForm } from 'react-hook-form';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { type Field, schemaFor } from '@/lib/sections';
import { cn } from '@/lib/utils';
import { FileInput, type FileValue } from './file-input';
import { fileNameOf } from './value';

/** Stored values → form values (null → '', a stored file key → a file object). */
export function toFormValues(fields: readonly Field[], record: Record<string, unknown> | null | undefined) {
   const out: Record<string, unknown> = {};
   for (const f of fields) {
      const v = record?.[f.key];
      if (f.type === 'boolean') out[f.key] = Boolean(v);
      else if (f.type === 'file') {
         const key = typeof v === 'string' ? v : (v as { key?: string } | null)?.key;
         out[f.key] = key
            ? ((typeof v === 'object' ? v : null) ?? { key, name: fileNameOf(key), mimeType: '', size: 0 })
            : null;
      } else out[f.key] = v === null || v === undefined ? '' : v;
   }
   return out;
}

/**
 * A form generated from field definitions, validated with the same zod schema as the server.
 * Submit it from outside with `<Button type='submit' form={id}>`.
 */
export function FieldForm({
   id,
   fields,
   defaults,
   employeeId,
   onSubmit,
   uploadKind = 'attachment',
}: {
   id: string;
   fields: readonly Field[];
   defaults: Record<string, unknown>;
   employeeId: number;
   onSubmit: (data: Record<string, unknown>) => Promise<void> | void;
   uploadKind?: 'photo' | 'attachment' | 'document';
}) {
   const form = useForm<FieldValues>({
      resolver: zodResolver(schemaFor(fields)) as never,
      defaultValues: defaults,
   });

   return (
      <form
         id={id}
         onSubmit={form.handleSubmit((data) => onSubmit(data as Record<string, unknown>))}
         className='grid grid-cols-1 gap-x-4 gap-y-5 sm:grid-cols-2'
         noValidate
      >
         {fields.map((f) => {
            const error = form.formState.errors[f.key]?.message as string | undefined;
            const wide = f.wide || f.type === 'textarea' || f.type === 'radio';
            return (
               <div key={f.key} className={cn('flex flex-col gap-1.5', wide && 'sm:col-span-2')}>
                  {f.type !== 'boolean' && (
                     <Label htmlFor={`${id}-${f.key}`} className='text-sm font-medium'>
                        {f.label}
                        {f.required && <span className='text-brand-accent'>*</span>}
                     </Label>
                  )}
                  <Controller
                     control={form.control}
                     name={f.key}
                     render={({ field }) => {
                        const common = { id: `${id}-${f.key}`, 'aria-invalid': !!error || undefined };
                        switch (f.type) {
                           case 'date':
                              return (
                                 <DatePicker
                                    id={common.id}
                                    invalid={!!error}
                                    aria-label={f.label}
                                    dropdowns
                                    clearable={!f.required}
                                    placeholder={f.placeholder ?? 'Pick a date'}
                                    value={String(field.value ?? '')}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                 />
                              );
                           case 'textarea':
                              return (
                                 <Textarea
                                    {...common}
                                    rows={4}
                                    value={String(field.value ?? '')}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    placeholder={f.placeholder}
                                 />
                              );
                           case 'select':
                              return (
                                 <Select
                                    value={String(field.value ?? '')}
                                    onValueChange={field.onChange}
                                    items={f.options!.map(([value, text]) => ({ value, label: text }))}
                                 >
                                    <SelectTrigger {...common}>
                                       <SelectValue placeholder='Choose…' />
                                    </SelectTrigger>
                                    <SelectContent>
                                       {f.options!.map(([value, text]) => (
                                          <SelectItem key={value} value={value}>
                                             {text}
                                          </SelectItem>
                                       ))}
                                    </SelectContent>
                                 </Select>
                              );
                           case 'radio':
                              return (
                                 <RadioGroup
                                    value={String(field.value ?? '')}
                                    onValueChange={field.onChange}
                                    className='flex flex-wrap gap-2'
                                    aria-label={f.label}
                                 >
                                    {f.options!.map(([value, text]) => (
                                       <label
                                          key={value}
                                          className='flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm transition-colors has-data-checked:border-primary has-data-checked:bg-accent has-data-checked:text-accent-foreground'
                                       >
                                          <RadioGroupItem value={value} />
                                          {text}
                                       </label>
                                    ))}
                                 </RadioGroup>
                              );
                           case 'boolean':
                              return (
                                 <label className='flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm font-medium'>
                                    {f.label}
                                    <Switch checked={Boolean(field.value)} onCheckedChange={field.onChange} />
                                 </label>
                              );
                           case 'file':
                              return (
                                 <FileInput
                                    value={field.value as FileValue}
                                    onChange={field.onChange}
                                    employeeId={employeeId}
                                    kind={uploadKind}
                                    accept={f.accept}
                                    invalid={!!error}
                                 />
                              );
                           default:
                              return (
                                 <Input
                                    {...common}
                                    type={
                                       f.type === 'number'
                                          ? 'number'
                                          : f.type === 'email'
                                            ? 'email'
                                            : f.type === 'tel'
                                              ? 'tel'
                                              : f.type === 'url'
                                                ? 'url'
                                                : 'text'
                                    }
                                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                                    min={f.min}
                                    max={f.max}
                                    step={f.step}
                                    placeholder={f.placeholder}
                                    value={String(field.value ?? '')}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                 />
                              );
                        }
                     }}
                  />
                  {error && <p className='text-xs font-medium text-destructive'>{error}</p>}
               </div>
            );
         })}
      </form>
   );
}
