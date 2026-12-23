import type { Metadata } from 'next';
import { count, eq } from 'drizzle-orm';
import { Suspense } from 'react';
import { localDate } from '@/lib/calendar';
import { loadRules } from '@/server/workforce/data';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { getViewer, scoped } from '../_lib';
import { LeaveView } from './_components/leave-view';

export const metadata: Metadata = { title: 'Leave' };

export default async function LeavePage() {
   const viewer = await getViewer();
   const { rules, reports } = await scoped(viewer, async () => ({
      rules: await loadRules(viewer.orgId),
      reports: viewer.employeeId
         ? ((
              await db.select({ n: count() }).from(employee).where(eq(employee.managerId, viewer.employeeId))
           )[0]?.n ?? 0)
         : 0,
   }));
   return (
      <Suspense>
         <LeaveView
            canApprove={viewer.isHr || reports > 0}
            isHr={viewer.isHr}
            hasProfile={!!viewer.employeeId}
            today={localDate(new Date(), rules.timezone)}
         />
      </Suspense>
   );
}
