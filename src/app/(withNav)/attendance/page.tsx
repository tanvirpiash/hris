import type { Metadata } from 'next';
import { count, eq } from 'drizzle-orm';
import { Suspense } from 'react';
import { localDate } from '@/lib/calendar';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { loadRules } from '@/server/workforce/data';
import { getViewer } from '../_lib';
import { AttendanceView } from './_components/attendance-view';

export const metadata: Metadata = { title: 'Attendance' };

export default async function AttendancePage() {
   const viewer = await getViewer();
   const rules = await loadRules();
   const reports = viewer.employeeId
      ? ((await db.select({ n: count() }).from(employee).where(eq(employee.managerId, viewer.employeeId)))[0]
           ?.n ?? 0)
      : 0;
   return (
      <Suspense>
         <AttendanceView
            today={localDate(new Date(), rules.timezone)}
            selfId={viewer.employeeId}
            canSeeTeam={viewer.isHr || reports > 0}
            isHr={viewer.isHr}
         />
      </Suspense>
   );
}
