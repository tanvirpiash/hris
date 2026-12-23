import type { Metadata } from 'next';
import { Suspense } from 'react';
import { localDate } from '@/lib/calendar';
import { loadRules } from '@/server/workforce/data';
import { requireHr } from '../_lib';
import { ReportsView } from './_components/reports-view';

export const metadata: Metadata = { title: 'Reports' };

export default async function ReportsPage() {
   await requireHr();
   const rules = await loadRules();
   return (
      <Suspense>
         <ReportsView today={localDate(new Date(), rules.timezone)} />
      </Suspense>
   );
}
