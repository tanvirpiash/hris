import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireHr } from '../_lib';
import { Directory } from './_components/directory';

export const metadata: Metadata = { title: 'Directory' };

export default async function DirectoryPage() {
   await requireHr();
   return (
      <Suspense>
         <Directory />
      </Suspense>
   );
}
