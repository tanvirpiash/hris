import type { Metadata } from 'next';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { ProfileView } from '@/components/profile/profile-view';
import { getViewer } from '../../_lib';

export const metadata: Metadata = { title: 'My profile' };

export default async function MyProfilePage({ params }: { params: Promise<{ section?: string[] }> }) {
   const viewer = await getViewer();
   if (!viewer.employeeId) {
      return (
         <Empty className='rounded-2xl bg-card py-16 shadow-soft'>
            <EmptyHeader>
               <EmptyTitle>No employee profile yet</EmptyTitle>
               <EmptyDescription>
                  This account isn’t linked to an employee record. Ask HR to set one up.
               </EmptyDescription>
            </EmptyHeader>
         </Empty>
      );
   }
   return (
      <ProfileView
         employeeId={viewer.employeeId}
         basePath='/profile'
         segments={(await params).section ?? []}
      />
   );
}
