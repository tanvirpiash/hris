import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { ProfileView } from '@/components/profile/profile-view';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { idParam, requireHr } from '../../../_lib';

type Props = { params: Promise<{ id: string; section?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
   const id = idParam((await params).id);
   const [e] = await db
      .select({ first: employee.firstName, last: employee.lastName })
      .from(employee)
      .where(eq(employee.id, id));
   return { title: e ? `${e.first} ${e.last}` : 'Employee' };
}

export default async function EmployeeProfilePage({ params }: Props) {
   await requireHr();
   const p = await params;
   const id = idParam(p.id);
   const [exists] = await db.select({ id: employee.id }).from(employee).where(eq(employee.id, id));
   if (!exists) notFound();
   return <ProfileView employeeId={id} basePath={`/employees/${id}`} segments={p.section ?? []} />;
}
