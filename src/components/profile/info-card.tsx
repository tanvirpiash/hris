'use client';

import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Field } from '@/lib/sections';
import { cn } from '@/lib/utils';
import { toFormValues } from './field-form';
import { SheetForm } from './sheet-form';
import { Value } from './value';

/** shadcn Card with a soft shadow, the base of every profile panel. */
export function Panel({
   title,
   description,
   action,
   className,
   children,
}: {
   title: React.ReactNode;
   description?: React.ReactNode;
   action?: React.ReactNode;
   className?: string;
   children: React.ReactNode;
}) {
   return (
      <Card
         className={cn(
            'gap-4 rounded-2xl py-5 shadow-soft ring-border [--card-spacing:--spacing(5)] md:[--card-spacing:--spacing(6)]',
            className,
         )}
      >
         <CardHeader>
            <CardTitle className='text-base font-bold'>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
            {action && <CardAction>{action}</CardAction>}
         </CardHeader>
         <CardContent>{children}</CardContent>
      </Card>
   );
}

/** Read-only grid of fields with an Edit button that opens the generated form. */
export function InfoCard({
   title,
   description,
   fields,
   record,
   employeeId,
   onSave,
   editable = true,
   className,
}: {
   title: string;
   description?: string;
   fields: readonly Field[];
   record: Record<string, unknown> | null;
   employeeId: number;
   onSave: (data: Record<string, unknown>) => Promise<unknown>;
   editable?: boolean;
   className?: string;
}) {
   const [open, setOpen] = useState(false);
   return (
      <Panel
         title={title}
         description={description}
         className={className}
         action={
            editable && (
               <Button variant='outline' size='sm' className='rounded-full' onClick={() => setOpen(true)}>
                  <Pencil />
                  Edit
               </Button>
            )
         }
      >
         <dl className='grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2'>
            {fields.map((f) => (
               <div key={f.key} className={cn('flex min-w-0 flex-col gap-1', f.wide && 'sm:col-span-2')}>
                  <dt className='eyebrow'>{f.label}</dt>
                  <dd className='truncate text-sm font-medium'>
                     <Value field={f} value={record?.[f.key]} />
                  </dd>
               </div>
            ))}
         </dl>
         <SheetForm
            open={open}
            onOpenChange={setOpen}
            title={`Edit ${title.toLowerCase()}`}
            fields={fields}
            defaults={toFormValues(fields, record)}
            employeeId={employeeId}
            onSave={onSave}
         />
      </Panel>
   );
}
