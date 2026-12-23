'use client';

import { Loader2, Paperclip, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { UploadedFile } from '@/lib/sections';
import { cn } from '@/lib/utils';
import { fileHref, fileNameOf } from './value';

/** Value of a file field in a form: a fresh upload, or the key already stored. */
export type FileValue = UploadedFile | null;

/** Uploads to /api/uploads as soon as a file is picked; the form submits only the resulting key. */
export function FileInput({
   value,
   onChange,
   employeeId,
   kind,
   accept,
   invalid,
}: {
   value: FileValue;
   onChange: (value: FileValue) => void;
   employeeId: number;
   kind: 'photo' | 'attachment' | 'document';
   accept?: string;
   invalid?: boolean;
}) {
   const input = useRef<HTMLInputElement>(null);
   const [busy, setBusy] = useState(false);
   const [error, setError] = useState<string | null>(null);

   async function upload(file: File) {
      setBusy(true);
      setError(null);
      try {
         const body = new FormData();
         body.set('file', file);
         body.set('employeeId', String(employeeId));
         body.set('kind', kind);
         const res = await fetch('/api/uploads', { method: 'POST', body });
         const json = (await res.json().catch(() => ({}))) as UploadedFile & { message?: string };
         if (!res.ok) throw new Error(json.message ?? 'Upload failed');
         onChange(json);
      } catch (err) {
         setError(err instanceof Error ? err.message : 'Upload failed');
      } finally {
         setBusy(false);
         if (input.current) input.current.value = '';
      }
   }

   return (
      <div className='flex flex-col gap-1.5'>
         {value ? (
            <div className='flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm'>
               <Paperclip className='size-4 shrink-0 text-primary' />
               <a
                  href={fileHref(value.key)}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='min-w-0 flex-1 truncate hover:underline'
               >
                  {value.name || fileNameOf(value.key)}
               </a>
               <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  onClick={() => onChange(null)}
                  aria-label='Remove file'
               >
                  <X />
               </Button>
            </div>
         ) : (
            <button
               type='button'
               onClick={() => input.current?.click()}
               disabled={busy}
               className={cn(
                  'flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-5 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent/40',
                  invalid && 'border-destructive/60',
               )}
            >
               {busy ? <Loader2 className='size-5 animate-spin' /> : <Upload className='size-5' />}
               <span className='font-medium text-foreground'>{busy ? 'Uploading…' : 'Choose a file'}</span>
               <span className='text-xs'>Images, PDF or Word, up to 4 MB</span>
            </button>
         )}
         <input
            ref={input}
            type='file'
            accept={accept}
            className='hidden'
            onChange={(e) => {
               const file = e.target.files?.[0];
               if (file) void upload(file);
            }}
         />
         {error && <p className='text-xs text-destructive'>{error}</p>}
      </div>
   );
}
