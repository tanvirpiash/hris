import type { Metadata } from 'next';
import { Suspense } from 'react';
import { localDate } from '@/lib/calendar';
import { loadRules } from '@/server/workforce/data';
import { getViewer } from '../_lib';
import { PayrollView } from './_components/payroll-view';

export const metadata: Metadata = { title: 'Payroll' };

export default async function PayrollPage() {
   const viewer = await getViewer();
   const rules = await loadRules();
   return (
      <Suspense>
         <PayrollView
            isHr={viewer.isHr}
            hasProfile={!!viewer.employeeId}
            today={localDate(new Date(), rules.timezone)}
         />
      </Suspense>
   );
}
