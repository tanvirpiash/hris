import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
   return (
      <div className='flex flex-col gap-6' aria-busy>
         <Skeleton className='h-40 rounded-2xl' />
         <div className='grid gap-5 lg:grid-cols-2'>
            <Skeleton className='h-64 rounded-2xl' />
            <Skeleton className='h-64 rounded-2xl' />
         </div>
      </div>
   );
}
