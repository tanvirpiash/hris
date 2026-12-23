'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, Copy, KeyRound, Loader2, LogOut, Plus, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useFormContext } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { LogoMark } from '@/components/brand/logo-mark';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
   Sheet,
   SheetContent,
   SheetDescription,
   SheetFooter,
   SheetHeader,
   SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChangePasswordDialog } from '@/components/layout/change-password-dialog';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { authClient } from '@/lib/auth-client';
import { cn } from '@/lib/utils';
import { useTRPC } from '@/trpc/react';

type Credentials = { company: string; username: string; temporaryPassword: string };

/** Mirrors the server's `hrInput` in `platform.ts`. */
const hrSchema = z.object({
   firstName: z.string().trim().min(1, 'Enter a first name.').max(60),
   lastName: z.string().trim().min(1, 'Enter a last name.').max(60),
   email: z.email('Enter a work email.'),
   username: z
      .string()
      .trim()
      .min(3, 'At least 3 characters.')
      .max(32, 'At most 32 characters.')
      .regex(/^[a-zA-Z0-9._-]+$/, 'Letters, numbers, dots, dashes and underscores only.'),
   designation: z.string().trim().min(2, 'Enter a job title.').max(80),
});
type HrValues = z.infer<typeof hrSchema>;
const emptyHr: HrValues = { firstName: '', lastName: '', email: '', username: '', designation: 'HR Manager' };

const newCompanySchema = z.object({
   name: z.string().trim().min(2, 'Name the company').max(80),
   hr: hrSchema,
});
type NewCompanyValues = z.infer<typeof newCompanySchema>;
const addHrSchema = z.object({ hr: hrSchema });
type AddHrValues = z.infer<typeof addHrSchema>;

function CopyField({ label, value }: { label: string; value: string }) {
   const [copied, setCopied] = useState(false);
   return (
      <div className='flex flex-col gap-1.5'>
         <span className='text-xs font-medium text-muted-foreground'>{label}</span>
         <div className='flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 font-mono text-sm'>
            <span className='flex-1 truncate'>{value}</span>
            <Button
               variant='ghost'
               size='icon-sm'
               aria-label={`Copy ${label.toLowerCase()}`}
               onClick={async () => {
                  await navigator.clipboard.writeText(value);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
               }}
            >
               {copied ? <Check className='size-4 text-success' /> : <Copy className='size-4' />}
            </Button>
         </div>
      </div>
   );
}

/** Username suggested from a work email (its local part). */
const local = (email: string) => email.split('@')[0]!.replace(/[^a-zA-Z0-9._-]/g, '');

/** HR admin's details: part of both the "New company" and the "Add HR admin" forms (under `hr`). */
function HrFields() {
   const form = useFormContext<{ hr: HrValues }>();
   const text = (name: Exclude<keyof HrValues, 'email'>, id: string, label: string, wide = false) => (
      <FormField
         control={form.control}
         name={`hr.${name}`}
         render={({ field }) => (
            <FormItem className={cn('gap-1.5', wide && 'sm:col-span-2')}>
               <Label htmlFor={id}>{label}</Label>
               <FormControl>
                  <Input id={id} {...field} />
               </FormControl>
               <FormMessage className='text-xs' />
            </FormItem>
         )}
      />
   );
   return (
      <div className='grid gap-4 sm:grid-cols-2'>
         {text('firstName', 'hr-first', 'First name')}
         {text('lastName', 'hr-last', 'Last name')}
         <FormField
            control={form.control}
            name='hr.email'
            render={({ field }) => (
               <FormItem className='gap-1.5 sm:col-span-2'>
                  <Label htmlFor='hr-email'>Work email</Label>
                  <FormControl>
                     <Input
                        id='hr-email'
                        type='email'
                        {...field}
                        onChange={(e) => {
                           // Suggest a username from the email until one is typed.
                           const username = form.getValues('hr.username');
                           if (!username || username === local(field.value)) {
                              form.setValue('hr.username', local(e.target.value), {
                                 shouldDirty: true,
                                 // If it's showing an error (after a failed submit), re-check so it clears.
                                 shouldValidate: Boolean(form.getFieldState('hr.username').error),
                              });
                           }
                           field.onChange(e);
                        }}
                     />
                  </FormControl>
                  <FormMessage className='text-xs' />
               </FormItem>
            )}
         />
         {text('username', 'hr-username', 'Username')}
         {text('designation', 'hr-title', 'Job title')}
      </div>
   );
}

export function PlatformView({ name }: { name: string }) {
   const trpc = useTRPC();
   const queryClient = useQueryClient();
   const router = useRouter();
   const companies = useQuery(trpc.platform.companies.queryOptions());
   const [creating, setCreating] = useState(false);
   const [addingTo, setAddingTo] = useState<{ id: number; name: string } | null>(null);
   const newCompany = useForm<NewCompanyValues>({
      resolver: zodResolver(newCompanySchema),
      defaultValues: { name: '', hr: emptyHr },
   });
   const addHrForm = useForm<AddHrValues>({
      resolver: zodResolver(addHrSchema),
      defaultValues: { hr: emptyHr },
   });
   const [credentials, setCredentials] = useState<Credentials | null>(null);
   const [changingPassword, setChangingPassword] = useState(false);
   const refresh = () => queryClient.invalidateQueries({ queryKey: trpc.platform.pathKey() });

   const create = useMutation(
      trpc.platform.createCompany.mutationOptions({
         onSuccess: (r) => {
            setCreating(false);
            newCompany.reset({ name: '', hr: emptyHr });
            setCredentials({ company: r.name, username: r.username, temporaryPassword: r.temporaryPassword });
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );
   const addHr = useMutation(
      trpc.platform.addHrAdmin.mutationOptions({
         onSuccess: (r) => {
            setAddingTo(null);
            addHrForm.reset({ hr: emptyHr });
            setCredentials({ company: r.name, username: r.username, temporaryPassword: r.temporaryPassword });
            void refresh();
         },
         onError: (e) => toast.error(e.message),
      }),
   );

   return (
      <div className='app-wash min-h-screen'>
         <header className='border-b border-nav-border bg-nav/90 backdrop-blur'>
            <div className='mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:px-6'>
               <LogoMark className='size-8' />
               <span className='text-lg font-bold tracking-tight'>
                  HRIS<span className='text-brand-accent'>.</span>
               </span>
               <Badge className='rounded-full border-0 bg-primary/10 text-primary'>Platform admin</Badge>
               <div className='ml-auto flex items-center gap-2'>
                  <span className='hidden text-sm text-muted-foreground sm:inline'>{name}</span>
                  <ThemeToggle />
                  <Button
                     variant='ghost'
                     size='icon'
                     className='rounded-full'
                     aria-label='Change password'
                     onClick={() => setChangingPassword(true)}
                  >
                     <KeyRound className='size-4' />
                  </Button>
                  <Button
                     variant='ghost'
                     size='icon'
                     className='rounded-full'
                     aria-label='Sign out'
                     onClick={async () => {
                        await authClient.signOut();
                        queryClient.clear();
                        router.push('/sign-in');
                        router.refresh();
                     }}
                  >
                     <LogOut className='size-4' />
                  </Button>
               </div>
            </div>
         </header>
         <main className='mx-auto flex max-w-6xl flex-col gap-6 p-4 md:p-6 lg:p-8'>
            <div className='flex flex-wrap items-end justify-between gap-4'>
               <div>
                  <p className='eyebrow text-primary'>Platform</p>
                  <h1 className='text-3xl font-extrabold'>Companies</h1>
                  <p className='text-muted-foreground'>
                     Each company’s data is separate. Create a company with its first HR admin; HR does the
                     rest.
                  </p>
               </div>
               <Button className='rounded-full' onClick={() => setCreating(true)}>
                  <Plus />
                  New company
               </Button>
            </div>

            {companies.data && companies.data.length === 0 ? (
               <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
                  <EmptyHeader>
                     <EmptyTitle>No companies yet</EmptyTitle>
                     <EmptyDescription>
                        Create the first one and hand its HR admin their login.
                     </EmptyDescription>
                  </EmptyHeader>
               </Empty>
            ) : (
               <Card className='gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border'>
                  <Table>
                     <TableHeader className='bg-muted/60'>
                        <TableRow className='hover:bg-transparent'>
                           {['Company', 'Employees', 'HR admins', 'Created', ''].map((h) => (
                              <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                                 {h}
                              </TableHead>
                           ))}
                        </TableRow>
                     </TableHeader>
                     <TableBody>
                        {!companies.data &&
                           Array.from({ length: 3 }, (_, i) => (
                              <TableRow key={i}>
                                 <TableCell colSpan={5}>
                                    <Skeleton className='h-6' />
                                 </TableCell>
                              </TableRow>
                           ))}
                        {companies.data?.map((c) => (
                           <TableRow key={c.id}>
                              <TableCell>
                                 <span className='flex items-center gap-3'>
                                    <span className='flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground'>
                                       <Building2 className='size-4' />
                                    </span>
                                    <span>
                                       <span className='block font-semibold'>
                                          {c.name}
                                          {c.isDemo && (
                                             <Badge className='ml-2 rounded-full border-0 bg-highlight/18 text-warning'>
                                                Demo · resets nightly
                                             </Badge>
                                          )}
                                       </span>
                                       <span className='block text-xs text-muted-foreground'>{c.slug}</span>
                                    </span>
                                 </span>
                              </TableCell>
                              <TableCell className='tabular-nums'>{c.employees}</TableCell>
                              <TableCell className='text-sm'>
                                 {c.hr.length
                                    ? c.hr.map((h) => (
                                         <span key={h.username} className='block'>
                                            {h.name}{' '}
                                            <span className='text-muted-foreground'>({h.username})</span>
                                         </span>
                                      ))
                                    : '—'}
                              </TableCell>
                              <TableCell className='text-sm text-muted-foreground'>
                                 {new Date(c.createdAt).toLocaleDateString('en-GB', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                 })}
                              </TableCell>
                              <TableCell className='text-right'>
                                 <Button
                                    variant='ghost'
                                    size='sm'
                                    className='rounded-full'
                                    onClick={() => setAddingTo({ id: c.id, name: c.name })}
                                 >
                                    <UserPlus />
                                    Add HR admin
                                 </Button>
                              </TableCell>
                           </TableRow>
                        ))}
                     </TableBody>
                  </Table>
               </Card>
            )}
         </main>

         <Sheet open={creating} onOpenChange={setCreating}>
            <SheetContent className='flex w-full flex-col gap-0 p-0 sm:max-w-lg'>
               <SheetHeader className='border-b bg-accent/40 px-6 py-5'>
                  <SheetTitle className='text-lg font-bold'>New company</SheetTitle>
                  <SheetDescription>
                     Starts with default work rules, leave types and public holidays; HR can change them.
                  </SheetDescription>
               </SheetHeader>
               <Form {...newCompany}>
                  <form
                     id='new-company'
                     className='flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-6'
                     onSubmit={newCompany.handleSubmit((v) => create.mutate(v))}
                  >
                     <FormField
                        control={newCompany.control}
                        name='name'
                        render={({ field }) => (
                           <FormItem className='gap-1.5'>
                              <Label htmlFor='company-name'>Company name</Label>
                              <FormControl>
                                 <Input id='company-name' placeholder='e.g. Acme Ltd.' {...field} />
                              </FormControl>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                     <div className='flex flex-col gap-3'>
                        <p className='text-sm font-semibold'>First HR admin</p>
                        <HrFields />
                        <p className='text-xs text-muted-foreground'>
                           They get a one-time password, shown once after you create the company.
                        </p>
                     </div>
                  </form>
               </Form>
               <SheetFooter className='flex-row justify-end gap-2 border-t px-6 py-4'>
                  <Button variant='outline' onClick={() => setCreating(false)}>
                     Cancel
                  </Button>
                  <Button type='submit' form='new-company' disabled={create.isPending}>
                     {create.isPending && <Loader2 className='animate-spin' />}
                     Create company
                  </Button>
               </SheetFooter>
            </SheetContent>
         </Sheet>

         <Dialog open={addingTo !== null} onOpenChange={(o) => !o && setAddingTo(null)}>
            <DialogContent>
               <DialogHeader>
                  <DialogTitle>Add an HR admin to {addingTo?.name}</DialogTitle>
                  <DialogDescription>They can manage everyone in this company.</DialogDescription>
               </DialogHeader>
               <Form {...addHrForm}>
                  <form
                     id='add-hr'
                     onSubmit={addHrForm.handleSubmit(
                        (v) => addingTo && addHr.mutate({ orgId: addingTo.id, hr: v.hr }),
                     )}
                  >
                     <HrFields />
                  </form>
               </Form>
               <DialogFooter>
                  <Button variant='outline' onClick={() => setAddingTo(null)}>
                     Cancel
                  </Button>
                  <Button type='submit' form='add-hr' disabled={addHr.isPending}>
                     {addHr.isPending && <Loader2 className='animate-spin' />}
                     Add HR admin
                  </Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>

         <Dialog open={credentials !== null} onOpenChange={(o) => !o && setCredentials(null)}>
            <DialogContent>
               <DialogHeader>
                  <DialogTitle>Login for {credentials?.company}</DialogTitle>
                  <DialogDescription>
                     Hand these to the HR admin. The password is shown only now; they should change it after
                     signing in.
                  </DialogDescription>
               </DialogHeader>
               {credentials && (
                  <div className='flex flex-col gap-3'>
                     <CopyField label='Username' value={credentials.username} />
                     <CopyField label='Temporary password' value={credentials.temporaryPassword} />
                  </div>
               )}
               <DialogFooter>
                  <Button onClick={() => setCredentials(null)}>Done</Button>
               </DialogFooter>
            </DialogContent>
         </Dialog>
         <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      </div>
   );
}
