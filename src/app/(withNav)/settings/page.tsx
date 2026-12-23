import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireHr } from '../_lib';
import { SettingsView } from './_components/settings-view';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
   await requireHr();
   return (
      <Suspense>
         <SettingsView />
      </Suspense>
   );
}
