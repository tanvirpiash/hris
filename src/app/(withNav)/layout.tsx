import { eq } from 'drizzle-orm';
import { AppShell } from '@/components/layout/AppShell';
import { fileUrl } from '@/lib/files';
import { requireSession } from '@/lib/session';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { getViewer, scoped } from './_lib';

export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
   const session = await requireSession();
   // Resolves the active company (or redirects accounts that have none).
   const viewer = await getViewer();
   const ownId = viewer.employeeId;
   const [own] = ownId
      ? await scoped(viewer, () =>
           db
              .select({ photoKey: employee.photoKey, designation: employee.designation })
              .from(employee)
              .where(eq(employee.id, ownId))
              .limit(1),
        )
      : [];
   const user = {
      name: session.user.name,
      email: session.user.email,
      isHr: viewer.isHr,
      isSuperAdmin: viewer.isSuperAdmin,
      photoUrl: own?.photoKey ? fileUrl(own.photoKey) : null,
      designation: own?.designation ?? null,
   };
   const company = {
      id: viewer.orgId,
      name: viewer.orgName,
      memberships: viewer.memberships.map((m) => ({ id: m.orgId, name: m.name, role: m.role })),
   };
   return (
      <AppShell user={user} company={company}>
         {children}
      </AppShell>
   );
}
