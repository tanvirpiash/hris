'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetFooter,
   SheetHeader,
   SheetTitle,
} from '@/components/ui/sheet';
import type { Field } from '@/lib/sections';
import { FieldForm } from './field-form';

/** A shadcn Sheet holding a generated form; closes on a successful save. */
export function SheetForm({
   open,
   onOpenChange,
   title,
   description,
   fields,
   defaults,
   employeeId,
   onSave,
   uploadKind,
   submitLabel = 'Save changes',
}: {
   open: boolean;
   onOpenChange: (open: boolean) => void;
   title: string;
   description?: string;
   fields: readonly Field[];
   defaults: Record<string, unknown>;
   employeeId: number;
   onSave: (data: Record<string, unknown>) => Promise<unknown>;
   uploadKind?: 'photo' | 'attachment' | 'document';
   submitLabel?: string;
}) {
   const [saving, setSaving] = useState(false);
   const formId = `sheet-form-${title.replace(/\W+/g, '-').toLowerCase()}`;

   async function submit(data: Record<string, unknown>) {
      setSaving(true);
      try {
         await onSave(data);
         toast.success('Saved');
         onOpenChange(false);
      } catch (err) {
         toast.error(err instanceof Error ? err.message : 'Could not save');
      } finally {
         setSaving(false);
      }
   }

   return (
      <Sheet open={open} onOpenChange={onOpenChange}>
         <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-xl'>
            <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
               <SheetTitle className='text-lg font-bold'>{title}</SheetTitle>
               {description && <SheetDescription>{description}</SheetDescription>}
            </SheetHeader>
            <div className='flex-1 overflow-y-auto px-6 py-6'>
               {open && (
                  <FieldForm
                     id={formId}
                     fields={fields}
                     defaults={defaults}
                     employeeId={employeeId}
                     onSubmit={submit}
                     uploadKind={uploadKind}
                  />
               )}
            </div>
            <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
               <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
                  Cancel
               </Button>
               <Button type='submit' form={formId} disabled={saving}>
                  {saving && <Loader2 className='animate-spin' />}
                  {submitLabel}
               </Button>
            </SheetFooter>
         </SheetContent>
      </Sheet>
   );
}
