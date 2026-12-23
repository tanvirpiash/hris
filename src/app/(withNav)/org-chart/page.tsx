import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getViewer } from '../_lib';
import { OrgChart } from './_components/org-chart';

export const metadata: Metadata = { title: 'Org chart' };

export default async function OrgChartPage() {
   const viewer = await getViewer();
   return (
      <Suspense>
         <OrgChart isHr={viewer.isHr} ownId={viewer.employeeId ?? null} />
      </Suspense>
   );
}
