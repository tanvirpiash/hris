'use client';

import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { monthName, taka } from '@/lib/money';
import { useTRPC } from '@/trpc/react';

/** The viewer's own payslips from finalized payrolls. */
export function MyPayslips() {
   const trpc = useTRPC();
   const { data } = useQuery(trpc.payroll.mine.queryOptions());
   if (data && data.length === 0) {
      return (
         <Empty className='rounded-2xl bg-card py-12 shadow-soft'>
            <EmptyHeader>
               <EmptyTitle>No payslips yet</EmptyTitle>
               <EmptyDescription>Payslips appear here once HR finalizes a month’s payroll.</EmptyDescription>
            </EmptyHeader>
         </Empty>
      );
   }
   return (
      <Card className='gap-0 overflow-hidden rounded-2xl py-0 shadow-soft ring-border'>
         <Table>
            <TableHeader className='bg-muted/60'>
               <TableRow className='hover:bg-transparent'>
                  {['Month', 'Gross', 'Deductions', 'Net pay', ''].map((h) => (
                     <TableHead key={h} className='h-10 text-xs font-semibold text-muted-foreground'>
                        {h}
                     </TableHead>
                  ))}
               </TableRow>
            </TableHeader>
            <TableBody>
               {!data &&
                  Array.from({ length: 3 }, (_, i) => (
                     <TableRow key={i}>
                        <TableCell colSpan={5}>
                           <Skeleton className='h-6' />
                        </TableCell>
                     </TableRow>
                  ))}
               {data?.map((p) => (
                  <TableRow key={p.id}>
                     <TableCell className='font-semibold'>{monthName(p.month)}</TableCell>
                     <TableCell className='tabular-nums'>{taka(p.gross)}</TableCell>
                     <TableCell className='text-destructive tabular-nums'>
                        − {taka(p.totalDeductions)}
                     </TableCell>
                     <TableCell className='font-bold tabular-nums'>{taka(p.net)}</TableCell>
                     <TableCell className='text-right'>
                        <Button
                           variant='outline'
                           size='sm'
                           className='rounded-full'
                           render={
                              <a
                                 href={`/api/payslips/${p.id}`}
                                 target='_blank'
                                 rel='noreferrer'
                                 aria-label={`Download payslip for ${monthName(p.month)}`}
                              />
                           }
                           nativeButton={false}
                        >
                           <Download />
                           Download PDF
                        </Button>
                     </TableCell>
                  </TableRow>
               ))}
            </TableBody>
         </Table>
      </Card>
   );
}
