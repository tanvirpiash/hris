'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import {
   ChevronLeft,
   ChevronRight,
   Download,
   LayoutGrid,
   List,
   MapPin,
   Search,
   UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { PersonAvatar } from '@/components/people/person-avatar';
import { SheetForm } from '@/components/profile/sheet-form';
import { formatDate } from '@/components/profile/value';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useUrlState } from '@/hooks/use-url-state';
import { DEPARTMENTS, EMPLOYEE_STATUSES, EMPLOYMENT_TYPES, label, WORK_LOCATIONS } from '@/lib/options';
import { type Field, JOB_FIELDS } from '@/lib/sections';
import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/server/api/root';
import { useTRPC } from '@/trpc/react';

type Person = RouterOutputs['employee']['directory']['rows'][number];
type Opts = readonly (readonly [string, string])[];

const ALL = '__all__';
const FILTERS = [
   { key: 'department', label: 'Department', all: 'All departments', options: DEPARTMENTS },
   { key: 'workLocation', label: 'Location', all: 'All locations', options: WORK_LOCATIONS },
   { key: 'employmentType', label: 'Type', all: 'All types', options: EMPLOYMENT_TYPES },
   { key: 'status', label: 'Status', all: 'Any status', options: EMPLOYEE_STATUSES },
] as const;
const STATUS_TONE: Record<string, string> = {
   active: 'bg-success/12 text-success border-success/25',
   on_leave: 'bg-highlight/15 text-warning border-highlight/30',
   resigned: 'bg-muted text-muted-foreground',
};

function FilterSelect({
   name,
   all,
   options,
   value,
   onChange,
}: {
   all: string;
   name: string;
   options: Opts;
   value?: string;
   onChange: (v?: string) => void;
}) {
   const items = [{ value: ALL, label: all }, ...options.map(([v, l]) => ({ value: v, label: l }))];
   return (
      <Select
         value={value ?? ALL}
         items={items}
         onValueChange={(v) => onChange(v === ALL || !v ? undefined : v)}
      >
         <SelectTrigger className='h-10 w-full rounded-full bg-card sm:w-44' aria-label={name}>
            <SelectValue />
         </SelectTrigger>
         <SelectContent>
            {items.map((i) => (
               <SelectItem key={i.value} value={i.value}>
                  {i.label}
               </SelectItem>
            ))}
         </SelectContent>
      </Select>
   );
}

function PersonCard({ p }: { p: Person }) {
   return (
      <Link
         href={`/employees/${p.id}`}
         className='group block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring'
      >
         <Card className='h-full items-center gap-3 rounded-2xl px-4 py-6 text-center shadow-soft ring-border transition-all group-hover:-translate-y-0.5 group-hover:ring-primary/40'>
            <PersonAvatar name={p.name} photoUrl={p.photoUrl} className='size-16 text-lg' />
            <div className='w-full min-w-0'>
               <p className='truncate font-bold'>{p.name}</p>
               <p className='truncate text-sm text-muted-foreground'>{p.designation}</p>
            </div>
            <div className='flex flex-wrap justify-center gap-1.5'>
               <Badge variant='secondary' className='rounded-full'>
                  {label(DEPARTMENTS, p.department)}
               </Badge>
               {p.status !== 'active' && (
                  <Badge variant='outline' className={cn('rounded-full', STATUS_TONE[p.status])}>
                     {label(EMPLOYEE_STATUSES, p.status)}
                  </Badge>
               )}
            </div>
            <p className='inline-flex items-center gap-1 text-xs text-muted-foreground'>
               <MapPin className='size-3.5' />
               {label(WORK_LOCATIONS, p.workLocation)} · {p.employeeCode}
            </p>
         </Card>
      </Link>
   );
}

function AddEmployee({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
   const trpc = useTRPC();
   const router = useRouter();
   const nextCode = useQuery({ ...trpc.employee.nextCode.queryOptions(), enabled: open });
   const create = useMutation(trpc.employee.create.mutationOptions());
   const [today] = useState(() => new Date().toISOString().slice(0, 10));
   const fields: Field[] = [
      { key: 'firstName', label: 'First name', type: 'text', required: true },
      { key: 'lastName', label: 'Last name', type: 'text', required: true },
      ...JOB_FIELDS,
   ];
   if (open && nextCode.isPending) return null;
   return (
      <SheetForm
         open={open}
         onOpenChange={onOpenChange}
         title='Add employee'
         description='Job details now; they can fill in the rest of their profile themselves.'
         fields={fields}
         defaults={{
            firstName: '',
            lastName: '',
            employeeCode: nextCode.data ?? '',
            designation: '',
            department: '',
            section: '',
            workLocation: 'dhaka',
            employmentType: 'full_time',
            joiningDate: today,
            idCardNumber: '',
            officialEmail: '',
            status: 'active',
         }}
         employeeId={0}
         submitLabel='Add employee'
         onSave={async (data) => {
            const { firstName, lastName, ...job } = data;
            const row = await create.mutateAsync({
               firstName: String(firstName),
               lastName: String(lastName),
               job,
            });
            router.push(`/employees/${row.id}`);
         }}
      />
   );
}

/** HR directory: everyone in the company, filtered and paged on the server. */
export function Directory() {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const [adding, setAdding] = useState(false);
   const [text, setText] = useState(params.get('q') ?? '');
   const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
   const view = params.get('view') === 'table' ? 'table' : 'grid';
   const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
   const pageSize = view === 'table' ? 25 : 24;
   const filters = Object.fromEntries(FILTERS.map((f) => [f.key, params.get(f.key) ?? undefined])) as Record<
      string,
      string | undefined
   >;
   const input = {
      page,
      pageSize,
      search: params.get('q') ?? '',
      sort: (params.get('sort') ?? 'name') as 'name' | 'joiningDate' | 'department' | 'employeeCode',
      sortDir: (params.get('dir') ?? 'asc') as 'asc' | 'desc',
      ...filters,
   } as Parameters<typeof trpc.employee.directory.queryOptions>[0];
   const list = useQuery(trpc.employee.directory.queryOptions(input, { placeholderData: keepPreviousData }));
   const total = list.data?.total ?? 0;
   const pages = Math.max(1, Math.ceil(total / pageSize));
   const set = (patch: Record<string, string | undefined>) =>
      setParams({ ...patch, page: 'page' in patch ? patch.page : undefined });

   const exportQuery = new URLSearchParams(params.toString());
   exportQuery.delete('page');
   exportQuery.delete('view');

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>People</p>
               <h1 className='text-3xl font-extrabold'>Directory</h1>
               <p className='text-muted-foreground'>
                  {list.data ? `${total.toLocaleString()} ${total === 1 ? 'person' : 'people'}` : 'Loading…'}{' '}
                  across the company.
               </p>
            </div>
            <div className='flex gap-2'>
               <a
                  href={`/api/export/employees?${exportQuery.toString()}`}
                  className={cn(buttonVariants({ variant: 'outline' }), 'rounded-full')}
                  download
               >
                  <Download />
                  Excel
               </a>
               <Button className='rounded-full' onClick={() => setAdding(true)}>
                  <UserPlus />
                  Add employee
               </Button>
            </div>
         </div>

         <div className='flex flex-col gap-3 lg:flex-row lg:items-center'>
            <span className='relative flex-1'>
               <Search className='pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground' />
               <Input
                  value={text}
                  onChange={(e) => {
                     setText(e.target.value);
                     const v = e.target.value;
                     clearTimeout(searchTimer.current);
                     searchTimer.current = setTimeout(() => set({ q: v.trim() || undefined }), 300);
                  }}
                  placeholder='Search by name, ID, designation or email'
                  className='h-10 rounded-full bg-card pl-10'
                  type='search'
               />
            </span>
            <div className='grid grid-cols-2 gap-2 sm:flex'>
               {FILTERS.map((f) => (
                  <FilterSelect
                     key={f.key}
                     name={f.label}
                     all={f.all}
                     options={f.options}
                     value={filters[f.key]}
                     onChange={(v) => set({ [f.key]: v })}
                  />
               ))}
            </div>
            <ToggleGroup
               variant='outline'
               value={[view]}
               onValueChange={(v: string[]) => v[0] && set({ view: v[0] === 'grid' ? undefined : v[0] })}
               aria-label='Layout'
            >
               <ToggleGroupItem value='grid' aria-label='Cards'>
                  <LayoutGrid />
               </ToggleGroupItem>
               <ToggleGroupItem value='table' aria-label='Table'>
                  <List />
               </ToggleGroupItem>
            </ToggleGroup>
         </div>

         {list.isPending ? (
            <div className='grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'>
               {Array.from({ length: 12 }, (_, i) => (
                  <Skeleton key={i} className='h-52 rounded-2xl' />
               ))}
            </div>
         ) : total === 0 ? (
            <Empty className='rounded-2xl bg-card py-16 shadow-soft'>
               <EmptyHeader>
                  <EmptyTitle>Nobody matches</EmptyTitle>
                  <EmptyDescription>Try a different search or clear a filter.</EmptyDescription>
               </EmptyHeader>
            </Empty>
         ) : view === 'grid' ? (
            <div
               className={cn(
                  'grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6',
                  list.isFetching && 'opacity-70',
               )}
            >
               {list.data!.rows.map((p) => (
                  <PersonCard key={p.id} p={p} />
               ))}
            </div>
         ) : (
            <Card
               className={cn(
                  'gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border',
                  list.isFetching && 'opacity-70',
               )}
            >
               <Table>
                  <TableHeader className='bg-muted/60'>
                     <TableRow className='hover:bg-transparent'>
                        {['Name', 'ID', 'Department', 'Location', 'Type', 'Joined', 'Status'].map((h) => (
                           <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                              {h}
                           </TableHead>
                        ))}
                     </TableRow>
                  </TableHeader>
                  <TableBody>
                     {list.data!.rows.map((p) => (
                        <TableRow key={p.id}>
                           <TableCell className='py-2.5'>
                              <Link
                                 href={`/employees/${p.id}`}
                                 className='flex items-center gap-3 hover:text-primary'
                              >
                                 <PersonAvatar name={p.name} photoUrl={p.photoUrl} className='size-9' />
                                 <span>
                                    <span className='block font-semibold'>{p.name}</span>
                                    <span className='block text-xs text-muted-foreground'>
                                       {p.designation}
                                    </span>
                                 </span>
                              </Link>
                           </TableCell>
                           <TableCell className='text-sm text-muted-foreground'>{p.employeeCode}</TableCell>
                           <TableCell className='text-sm'>{label(DEPARTMENTS, p.department)}</TableCell>
                           <TableCell className='text-sm'>{label(WORK_LOCATIONS, p.workLocation)}</TableCell>
                           <TableCell className='text-sm'>
                              {label(EMPLOYMENT_TYPES, p.employmentType)}
                           </TableCell>
                           <TableCell className='text-sm whitespace-nowrap'>
                              {formatDate(p.joiningDate)}
                           </TableCell>
                           <TableCell>
                              <Badge variant='outline' className={cn('rounded-full', STATUS_TONE[p.status])}>
                                 {label(EMPLOYEE_STATUSES, p.status)}
                              </Badge>
                           </TableCell>
                        </TableRow>
                     ))}
                  </TableBody>
               </Table>
            </Card>
         )}

         {total > pageSize && (
            <div className='flex items-center justify-between gap-3 text-sm text-muted-foreground'>
               <span>
                  Page {page} of {pages}
               </span>
               <div className='flex gap-2'>
                  <Button
                     variant='outline'
                     className='rounded-full'
                     disabled={page <= 1}
                     onClick={() => set({ page: String(page - 1) })}
                  >
                     <ChevronLeft />
                     Previous
                  </Button>
                  <Button
                     variant='outline'
                     className='rounded-full'
                     disabled={page >= pages}
                     onClick={() => set({ page: String(page + 1) })}
                  >
                     Next
                     <ChevronRight />
                  </Button>
               </div>
            </div>
         )}

         <AddEmployee open={adding} onOpenChange={setAdding} />
      </div>
   );
}
