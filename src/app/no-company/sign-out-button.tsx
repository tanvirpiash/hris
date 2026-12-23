'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth-client';

export function SignOutButton() {
   const router = useRouter();
   return (
      <Button
         variant='outline'
         className='rounded-full'
         onClick={async () => {
            await authClient.signOut();
            router.push('/sign-in');
            router.refresh();
         }}
      >
         <LogOut />
         Sign out
      </Button>
   );
}
