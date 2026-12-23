import type { Metadata } from 'next';
import { and, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { ProfileView } from '@/components/profile/profile-view';
import { db, withOrgScope } from '@/server/db';
import { employee } from '@/server/db/schema';
import { getMaybeViewer, idParam, requireHr, scoped } from '../../../_lib';

type Props = { params: Promise<{ id: string; section?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
   const id = idParam((await params).id);
   // Metadata runs before the page's checks: only HR of the employee's own company sees the name.
   const viewer = await getMaybeViewer();
   if (viewer.orgId === null || !viewer.isHr) return { title: 'Employee' };
   const orgId = viewer.orgId;
   const [e] = await withOrgScope(orgId, () =>
      db
         .select({ first: employee.firstName, last: employee.lastName })
         .from(employee)
         .where(and(eq(employee.id, id), eq(employee.organizationId, orgId))),
   );
   return { title: e ? `${e.first} ${e.last}` : 'Employee' };
}

export default async function EmployeeProfilePage({ params }: Props) {
   const viewer = await requireHr();
   const p = await params;
   const id = idParam(p.id);
   // Another company's employee is simply "not found".
   const [exists] = await scoped(viewer, () =>
      db
         .select({ id: employee.id })
         .from(employee)
         .where(and(eq(employee.id, id), eq(employee.organizationId, viewer.orgId))),
   );
   if (!exists) notFound();
   return <ProfileView employeeId={id} basePath={`/employees/${id}`} segments={p.section ?? []} />;
}
