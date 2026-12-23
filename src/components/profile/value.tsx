import { FileText, Paperclip } from 'lucide-react';
import { label } from '@/lib/options';
import type { Field } from '@/lib/sections';

export const fileHref = (key: string) => `/api/files/${key}`;
/** Original file name from a storage key (`<time>-<id>-name.pdf` → `name.pdf`). */
export const fileNameOf = (key: string) =>
   key
      .split('/')
      .pop()!
      .replace(/^\d+-[0-9a-f]{8}-/, '');

export function formatDate(value: string) {
   const d = new Date(`${value}T00:00:00`);
   return Number.isNaN(d.getTime())
      ? value
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A stored value, displayed for people (labels instead of codes, dates, units, file links). */
export function Value({ field, value }: { field: Field; value: unknown }) {
   if (value === null || value === undefined || value === '')
      return <span className='text-muted-foreground/70'>—</span>;
   switch (field.type) {
      case 'select':
      case 'radio':
         return <>{label(field.options!, String(value))}</>;
      case 'date':
         return <>{formatDate(String(value))}</>;
      case 'boolean':
         return <>{value ? 'Yes' : 'No'}</>;
      case 'number':
         return (
            <span className='tabular-nums'>
               {field.plain ? String(value) : Number(value).toLocaleString()}
               {field.unit && <span className='ml-1 text-muted-foreground'>{field.unit}</span>}
               {field.key === 'proportion' && '%'}
            </span>
         );
      case 'url':
         return (
            <a
               href={String(value)}
               target='_blank'
               rel='noopener noreferrer'
               className='text-primary underline-offset-4 hover:underline'
            >
               {String(value).replace(/^https?:\/\/(www\.)?/, '')}
            </a>
         );
      case 'email':
         return (
            <a href={`mailto:${value}`} className='text-primary underline-offset-4 hover:underline'>
               {String(value)}
            </a>
         );
      case 'file': {
         const key = String(value);
         return (
            <a
               href={fileHref(key)}
               target='_blank'
               rel='noopener noreferrer'
               className='inline-flex max-w-48 items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground hover:bg-accent/70'
            >
               {/\.(pdf|docx?)$/i.test(key) ? (
                  <FileText className='size-3.5 shrink-0' />
               ) : (
                  <Paperclip className='size-3.5 shrink-0' />
               )}
               <span className='truncate'>{fileNameOf(key)}</span>
            </a>
         );
      }
      default:
         return <>{String(value)}</>;
   }
}
