import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/session';
import { PlatformView } from './_components/platform-view';

export const metadata: Metadata = { title: 'Platform admin' };

/** The platform owner's page: companies and their HR admins. Everyone else is sent home. */
export default async function PlatformPage() {
   const session = await requireSession();
   if (session.user.role !== 'admin') redirect('/');
   return <PlatformView name={session.user.name} />;
}
