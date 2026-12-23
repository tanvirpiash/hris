import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import { employeeRouter } from './routers/employee';
import { recordsRouter } from './routers/records';
import { createCallerFactory, createTRPCRouter } from './trpc';

export const appRouter = createTRPCRouter({
   employee: employeeRouter,
   records: recordsRouter,
});

export type AppRouter = typeof appRouter;
export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export const createCaller = createCallerFactory(appRouter);
