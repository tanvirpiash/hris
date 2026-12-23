'use client';

import { useQuery } from '@tanstack/react-query';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlState } from '@/hooks/use-url-state';
import { useTRPC } from '@/trpc/react';
import { LoansAdmin, MyLoans } from './loans-tab';
import { MyPayslips } from './my-payslips';
import { RunTab } from './run-tab';
import { SalariesTab } from './salaries-tab';

type Tab = 'run' | 'salaries' | 'loans' | 'mine' | 'myloans';

export function PayrollView({
   isHr,
   hasProfile,
   today,
}: {
   isHr: boolean;
   hasProfile: boolean;
   today: string;
}) {
   const trpc = useTRPC();
   const [params, setParams] = useUrlState();
   const pendingLoans = useQuery({ ...trpc.loan.pendingCount.queryOptions(), enabled: isHr });
   const requested = params.get('tab');
   const allowed: Tab[] = isHr
      ? ['run', 'salaries', 'loans', ...(hasProfile ? (['mine', 'myloans'] as const) : [])]
      : ['mine', 'myloans'];
   const tab: Tab = allowed.includes(requested as Tab) ? (requested as Tab) : allowed[0]!;
   const defaultTab = allowed[0]!;

   return (
      <div className='flex flex-col gap-6'>
         <div className='flex flex-wrap items-end justify-between gap-4'>
            <div>
               <p className='eyebrow text-primary'>Pay</p>
               <h1 className='text-3xl font-extrabold'>{isHr ? 'Payroll' : 'My pay'}</h1>
               <p className='text-muted-foreground'>
                  {isHr
                     ? 'Salaries, monthly payroll, payslips, loans and advances.'
                     : 'Your payslips, salary loans and advances.'}
               </p>
            </div>
            {(isHr || hasProfile) && (
               <Tabs
                  value={tab}
                  onValueChange={(v) => setParams({ tab: v === defaultTab ? null : String(v), month: null })}
               >
                  <TabsList>
                     {isHr && (
                        <>
                           <TabsTrigger value='run'>Monthly payroll</TabsTrigger>
                           <TabsTrigger value='salaries'>Salaries</TabsTrigger>
                           <TabsTrigger value='loans'>
                              Loans & advances
                              {(pendingLoans.data ?? 0) > 0 && (
                                 <span className='ml-1 rounded-full bg-brand-accent px-1.5 text-xs font-bold text-white'>
                                    {pendingLoans.data}
                                 </span>
                              )}
                           </TabsTrigger>
                        </>
                     )}
                     {hasProfile && (
                        <TabsTrigger value='mine'>{isHr ? 'My payslips' : 'Payslips'}</TabsTrigger>
                     )}
                     {hasProfile && (
                        <TabsTrigger value='myloans'>
                           {isHr ? 'My loans & advances' : 'Loans & advances'}
                        </TabsTrigger>
                     )}
                  </TabsList>
               </Tabs>
            )}
         </div>
         {tab === 'run' && <RunTab today={today} />}
         {tab === 'salaries' && <SalariesTab today={today} />}
         {tab === 'loans' && <LoansAdmin />}
         {tab === 'myloans' && hasProfile && <MyLoans />}
         {tab === 'mine' &&
            (hasProfile ? (
               <MyPayslips />
            ) : (
               <p className='text-sm text-muted-foreground'>This account isn’t linked to an employee.</p>
            ))}
      </div>
   );
}
