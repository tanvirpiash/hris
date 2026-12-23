import type { Metadata } from 'next';
import { getViewer } from './_lib';
import { Overview } from './_components/overview';

export const metadata: Metadata = { title: 'Overview' };

export default async function OverviewPage() {
   const viewer = await getViewer();
   return <Overview isHr={viewer.isHr} />;
}
