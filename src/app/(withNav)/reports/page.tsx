import type { Metadata } from 'next';
import { Suspense } from 'react';
import { localDate } from '@/lib/calendar';
import { loadRules } from '@/server/workforce/data';
import { requireHr, scoped } from '../_lib';
import { ReportsView } from './_components/reports-view';

export const metadata: Metadata = { title: 'Reports' };

export default async function ReportsPage() {
   const viewer = await requireHr();
   const rules = await scoped(viewer, () => loadRules(viewer.orgId));
   return (
      <Suspense>
         <ReportsView today={localDate(new Date(), rules.timezone)} />
      </Suspense>
   );
}
