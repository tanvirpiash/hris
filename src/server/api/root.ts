import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { attendanceRouter } from './routers/attendance';
import { correctionRouter } from './routers/correction';
import { employeeRouter } from './routers/employee';
import { leaveRouter } from './routers/leave';
import { loanRouter } from './routers/loan';
import { notificationRouter } from './routers/notification';
import { payrollRouter } from './routers/payroll';
import { recordsRouter } from './routers/records';
import { reportRouter } from './routers/report';
import { settingsRouter } from './routers/settings';
import { createCallerFactory, createTRPCRouter } from './trpc';

export const appRouter = createTRPCRouter({
   employee: employeeRouter,
   records: recordsRouter,
   attendance: attendanceRouter,
   leave: leaveRouter,
   settings: settingsRouter,
   correction: correctionRouter,
   notification: notificationRouter,
   report: reportRouter,
   payroll: payrollRouter,
   loan: loanRouter,
});

export type AppRouter = typeof appRouter;
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export const createCaller = createCallerFactory(appRouter);
