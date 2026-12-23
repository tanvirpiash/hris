import { eq } from 'drizzle-orm';
import { AppShell } from '@/components/layout/AppShell';
import { requireSession } from '@/lib/session';
import { db } from '@/server/db';
import { employee } from '@/server/db/schema';
import { fileUrl } from '@/lib/files';

export default async function SignedInLayout({ children }: { children: React.ReactNode }) {
   const session = await requireSession();
   const [own] = await db
      .select({ photoKey: employee.photoKey, designation: employee.designation })
      .from(employee)
      .where(eq(employee.userId, session.user.id))
      .limit(1);
   const user = {
      name: session.user.name,
      email: session.user.email,
      role: session.user.role ?? 'user',
      photoUrl: own?.photoKey ? fileUrl(own.photoKey) : null,
      designation: own?.designation ?? null,
   };
   return <AppShell user={user}>{children}</AppShell>;
}
