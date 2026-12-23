'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { type Field, LIST_SECTIONS, type ListSectionId } from '@/lib/sections';
import { useTRPC } from '@/trpc/react';
import { PersonAvatar } from '@/components/people/person-avatar';
import { toFormValues } from './field-form';
import { SheetForm } from './sheet-form';
import { fileHref, formatDate, Value } from './value';

type Row = Record<string, unknown> & { id: number };

/** Documents store the file as four columns; the form and table see one `file` value. */
function rowValue(section: ListSectionId, row: Row, key: string): unknown {
   if (section === 'documents' && key === 'file') {
      return row.fileKey
         ? { key: row.fileKey, name: row.fileName, mimeType: row.mimeType, size: row.size }
         : null;
   }
   return row[key];
}

function Cell({
   section,
   field,
   row,
}: {
   section: ListSectionId;
   field: Field | undefined;
   row: Row;
   columnKey: string;
}) {
   if (!field) return null;
   const value = rowValue(section, row, field.key);
   if (field.type === 'file' && field.key === 'photoKey') {
      return (
         <PersonAvatar
            name={String(row.name ?? '')}
            photoUrl={value ? fileHref(String(value)) : null}
            className='size-8'
         />
      );
   }
   if (field.type === 'file' && value && typeof value === 'object') {
      return <Value field={field} value={(value as { key: string }).key} />;
   }
   return <Value field={field} value={value} />;
}

/**
 * One list section of a profile (qualifications, employment history, nominees, …), generated from
 * its definition in lib/sections.ts: search, table, add / edit sheet and delete confirmation.
 */
export function RecordSection({
   section,
   employeeId,
   readOnly = false,
}: {
   section: ListSectionId;
   employeeId: number;
   readOnly?: boolean;
}) {
   const def = LIST_SECTIONS[section];
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const listOptions = trpc.records.list.queryOptions({ section, employeeId });
   const list = useQuery(listOptions);
   const [search, setSearch] = useState('');
   const [editing, setEditing] = useState<Row | 'new' | null>(null);
   const [deleting, setDeleting] = useState<Row | null>(null);

   const refresh = () => queryClient.invalidateQueries({ queryKey: listOptions.queryKey });
   const create = useMutation(trpc.records.create.mutationOptions({ onSuccess: refresh }));
   const update = useMutation(trpc.records.update.mutationOptions({ onSuccess: refresh }));
   const remove = useMutation(
      trpc.records.remove.mutationOptions({
         onSuccess: () => {
            toast.success(`Removed the ${def.noun}`);
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   const rows = useMemo(() => {
      const all = (list.data ?? []) as Row[];
      const q = search.trim().toLowerCase();
      if (!q) return all;
      return all.filter((r) =>
         def.searchable.some((k) =>
            String(r[k] ?? '')
               .toLowerCase()
               .includes(q),
         ),
      );
   }, [list.data, search, def.searchable]);

   const fieldByKey = new Map(def.fields.map((f) => [f.key, f]));
   const columns = def.columns.map((key) => ({
      key,
      field: key === 'createdAt' ? ({ key, label: 'Added', type: 'date' } as Field) : fieldByKey.get(key),
   }));
   const nomineeTotal =
      section === 'nominees'
         ? ((list.data ?? []) as Row[]).reduce((n, r) => n + Number(r.proportion ?? 0), 0)
         : null;

   return (
      <section className='flex flex-col gap-4'>
         <div className='flex flex-wrap items-end justify-between gap-3'>
            <div>
               <h2 className='text-lg font-bold'>{def.title}</h2>
               <p className='text-sm text-muted-foreground'>{def.description}</p>
            </div>
            <div className='flex items-center gap-2'>
               {(list.data?.length ?? 0) > 3 && (
                  <span className='relative'>
                     <Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
                     <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder='Search'
                        className='h-9 w-44 pl-9'
                        type='search'
                     />
                  </span>
               )}
               {!readOnly && (
                  <Button onClick={() => setEditing('new')} className='rounded-full'>
                     <Plus />
                     Add {def.noun}
                  </Button>
               )}
            </div>
         </div>

         {nomineeTotal !== null && (list.data?.length ?? 0) > 0 && (
            <div className='flex items-center gap-3 text-sm'>
               <div className='h-2 flex-1 overflow-hidden rounded-full bg-muted'>
                  <div
                     className={
                        nomineeTotal === 100
                           ? 'h-full rounded-full bg-success'
                           : 'h-full rounded-full bg-highlight'
                     }
                     style={{ width: `${Math.min(nomineeTotal, 100)}%` }}
                  />
               </div>
               <span className='font-semibold tabular-nums'>{nomineeTotal}% assigned</span>
            </div>
         )}

         <Card className='gap-0 overflow-hidden py-0 shadow-soft ring-border'>
            {list.isPending ? (
               <div className='flex flex-col gap-3 p-5'>
                  {Array.from({ length: 3 }, (_, i) => (
                     <Skeleton key={i} className='h-6 w-full' />
                  ))}
               </div>
            ) : rows.length === 0 ? (
               <Empty className='py-12'>
                  <EmptyHeader>
                     <EmptyTitle>{search ? 'No matches' : `No ${def.title.toLowerCase()} yet`}</EmptyTitle>
                     <EmptyDescription>{search ? 'Try another search.' : def.description}</EmptyDescription>
                  </EmptyHeader>
                  {!readOnly && !search && (
                     <EmptyContent>
                        <Button variant='outline' className='rounded-full' onClick={() => setEditing('new')}>
                           <Plus />
                           Add {def.noun}
                        </Button>
                     </EmptyContent>
                  )}
               </Empty>
            ) : (
               <Table>
                  <TableHeader className='bg-muted/60'>
                     <TableRow className='hover:bg-transparent'>
                        {columns.map((c) => (
                           <TableHead
                              key={c.key}
                              className='h-10 text-xs font-semibold whitespace-nowrap text-muted-foreground'
                           >
                              {c.key === 'photoKey' ? <span className='sr-only'>Photo</span> : c.field?.label}
                           </TableHead>
                        ))}
                        {!readOnly && <TableHead className='w-24' />}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                     {rows.map((row) => (
                        <TableRow key={row.id}>
                           {columns.map((c) => (
                              <TableCell key={c.key} className='max-w-64 truncate py-3 text-sm'>
                                 {c.key === 'createdAt' ? (
                                    formatDate(new Date(String(row.createdAt)).toISOString().slice(0, 10))
                                 ) : (
                                    <Cell section={section} field={c.field} row={row} columnKey={c.key} />
                                 )}
                              </TableCell>
                           ))}
                           {!readOnly && (
                              <TableCell className='py-2 text-right whitespace-nowrap'>
                                 <Button
                                    variant='ghost'
                                    size='icon-sm'
                                    onClick={() => setEditing(row)}
                                    aria-label={`Edit ${def.noun}`}
                                 >
                                    <Pencil />
                                 </Button>
                                 <Button
                                    variant='ghost'
                                    size='icon-sm'
                                    className='text-destructive hover:bg-destructive/10 hover:text-destructive'
                                    onClick={() => setDeleting(row)}
                                    aria-label={`Delete ${def.noun}`}
                                 >
                                    <Trash2 />
                                 </Button>
                              </TableCell>
                           )}
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            )}
         </Card>

         <SheetForm
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            title={editing === 'new' ? `Add ${def.noun}` : `Edit ${def.noun}`}
            description={def.description}
            fields={def.fields}
            defaults={toFormValues(
               def.fields,
               editing && editing !== 'new'
                  ? Object.fromEntries(def.fields.map((f) => [f.key, rowValue(section, editing, f.key)]))
                  : null,
            )}
            employeeId={employeeId}
            uploadKind={
               section === 'documents' ? 'document' : section === 'nominees' ? 'photo' : 'attachment'
            }
            submitLabel={editing === 'new' ? `Add ${def.noun}` : 'Save changes'}
            onSave={(data) =>
               editing === 'new'
                  ? create.mutateAsync({ section, employeeId, data })
                  : update.mutateAsync({ section, id: (editing as Row).id, data })
            }
         />

         <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>Delete this {def.noun}?</AlertDialogTitle>
                  <AlertDialogDescription>
                     It will be removed from the profile. This can’t be undone.
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel>Keep it</AlertDialogCancel>
                  <AlertDialogAction
                     variant='destructive'
                     onClick={() => {
                        if (deleting) remove.mutate({ section, id: deleting.id });
                        setDeleting(null);
                     }}
                  >
                     Delete
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </section>
   );
}
