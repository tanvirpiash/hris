'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleAlert, Loader2, Sparkles, UserRound } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { authClient } from '@/lib/auth-client';
import { signInAsDemo } from '../actions';

const schema = z.object({
   username: z.string().trim().min(1, 'Username is required'),
   password: z.string().min(1, 'Password is required'),
});

type SignInValues = z.infer<typeof schema>;

/** Only same-origin relative paths ("/x", not "//host" or "/\host"). */
function safeCallbackUrl(raw: string | null) {
   if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
   return raw;
}

export function SignInForm({ demoEnabled = false }: { demoEnabled?: boolean }) {
   const router = useRouter();
   const searchParams = useSearchParams();
   const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'));
   const [isLoading, setLoading] = useState(false);
   const [formError, setFormError] = useState<string | null>(null);
   const [isDemoPending, startDemo] = useTransition();
   const [demoRole, setDemoRole] = useState<'hr' | 'employee' | null>(null);

   function onDemo(role: 'hr' | 'employee') {
      setFormError(null);
      setDemoRole(role);
      startDemo(async () => {
         const result = await signInAsDemo(role);
         if (!result.ok) {
            setFormError(result.error);
            toast.error(result.error);
            return;
         }
         toast.success(
            role === 'hr' ? 'Signed in to the demo as HR' : 'Signed in to the demo as an employee',
         );
         router.push(callbackUrl);
         router.refresh();
      });
   }

   const form = useForm<SignInValues>({
      resolver: zodResolver(schema),
      defaultValues: { username: '', password: '' },
   });

   async function onSubmit(values: SignInValues) {
      setLoading(true);
      setFormError(null);
      try {
         const { error } = await authClient.signIn.username({
            username: values.username,
            password: values.password,
         });
         if (error) {
            const message = error.message ?? 'Invalid username or password';
            setFormError(message);
            toast.error(message);
            setLoading(false);
            return;
         }
         router.push(callbackUrl);
         router.refresh();
      } catch {
         const message = 'Could not reach the server. Please try again.';
         setFormError(message);
         toast.error(message);
         setLoading(false);
      }
   }

   return (
      <Form {...form}>
         <form onSubmit={form.handleSubmit(onSubmit)} className='flex flex-col gap-5' noValidate>
            <FormField
               control={form.control}
               name='username'
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>Username</FormLabel>
                     <FormControl>
                        <Input {...field} type='text' placeholder='Username' autoComplete='username' />
                     </FormControl>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <FormField
               control={form.control}
               name='password'
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>Password</FormLabel>
                     <FormControl>
                        <Input
                           {...field}
                           type='password'
                           placeholder='Enter your password'
                           autoComplete='current-password'
                        />
                     </FormControl>
                     <FormMessage />
                  </FormItem>
               )}
            />
            {formError && (
               <div
                  role='alert'
                  className='flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive ring-1 ring-destructive/20 ring-inset'
               >
                  <CircleAlert className='mt-0.5 size-4 shrink-0' aria-hidden />
                  <span>{formError}</span>
               </div>
            )}
            <Button
               type='submit'
               disabled={isLoading || isDemoPending}
               className='mt-1 h-11 w-full rounded-full'
            >
               {isLoading && <Loader2 className='size-4 animate-spin' aria-hidden />}
               Sign in
            </Button>
            {demoEnabled && (
               <>
                  <div className='flex items-center gap-3' aria-hidden>
                     <span className='h-px flex-1 bg-border' />
                     <span className='eyebrow'>or</span>
                     <span className='h-px flex-1 bg-border' />
                  </div>
                  <div className='flex flex-col gap-2'>
                     <div className='grid grid-cols-2 gap-2'>
                        {(
                           [
                              { role: 'hr', label: 'Demo as HR', Icon: Sparkles },
                              { role: 'employee', label: 'Demo as employee', Icon: UserRound },
                           ] as const
                        ).map(({ role, label, Icon }) => (
                           <Button
                              key={role}
                              type='button'
                              variant='outline'
                              className='h-11 w-full rounded-full'
                              disabled={isLoading || isDemoPending}
                              onClick={() => onDemo(role)}
                           >
                              {isDemoPending && demoRole === role ? (
                                 <Loader2 className='size-4 animate-spin' aria-hidden />
                              ) : (
                                 <Icon className='size-4 text-brand-accent' aria-hidden />
                              )}
                              {label}
                           </Button>
                        ))}
                     </div>
                     <p className='text-center text-xs text-muted-foreground'>
                        Explore a sample company as its HR manager, or as an employee who checks in, asks for
                        leave and sees payslips. The demo resets every night at 00:00 (Dhaka).
                     </p>
                  </div>
               </>
            )}
         </form>
      </Form>
   );
}
