'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogFooter,
   DialogHeader,
   DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authClient } from '@/lib/auth-client';

const schema = z
   .object({
      current: z.string().min(1, 'Enter your current password.'),
      next: z.string().min(10, 'At least 10 characters.'),
      again: z.string(),
   })
   .refine((v) => v.again === v.next, { message: 'The passwords don’t match.', path: ['again'] });
type Values = z.infer<typeof schema>;

const empty: Values = { current: '', next: '', again: '' };

/** Change your own password (e.g. the one-time password the platform admin handed over). */
export function ChangePasswordDialog({
   open,
   onOpenChange,
}: {
   open: boolean;
   onOpenChange: (o: boolean) => void;
}) {
   const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty });
   const close = () => {
      onOpenChange(false);
      form.reset(empty);
   };
   const fields = [
      { name: 'current', id: 'pw-current', label: 'Current password', autoComplete: 'current-password' },
      { name: 'next', id: 'pw-new', label: 'New password', autoComplete: 'new-password' },
      { name: 'again', id: 'pw-again', label: 'New password again', autoComplete: 'new-password' },
   ] as const;
   return (
      <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
         <DialogContent>
            <DialogHeader>
               <DialogTitle>Change password</DialogTitle>
               <DialogDescription>Other devices stay signed in until their session ends.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
               <form
                  id='change-password'
                  className='flex flex-col gap-4'
                  onSubmit={form.handleSubmit(async (v) => {
                     const { error } = await authClient.changePassword({
                        currentPassword: v.current,
                        newPassword: v.next,
                     });
                     if (error) {
                        toast.error(error.message ?? 'Could not change the password');
                        return;
                     }
                     toast.success('Password changed');
                     close();
                  })}
               >
                  {fields.map((f) => (
                     <FormField
                        key={f.name}
                        control={form.control}
                        name={f.name}
                        render={({ field }) => (
                           <FormItem className='gap-1.5'>
                              <Label htmlFor={f.id}>{f.label}</Label>
                              <FormControl>
                                 <Input id={f.id} type='password' autoComplete={f.autoComplete} {...field} />
                              </FormControl>
                              <FormMessage className='text-xs' />
                           </FormItem>
                        )}
                     />
                  ))}
               </form>
            </Form>
            <DialogFooter>
               <Button variant='outline' onClick={close}>
                  Cancel
               </Button>
               <Button type='submit' form='change-password' disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className='animate-spin' />}
                  Change password
               </Button>
            </DialogFooter>
         </DialogContent>
      </Dialog>
   );
}
