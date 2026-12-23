import 'server-only';
import { dehydrate, type FetchQueryOptions, HydrationBoundary, type QueryKey } from '@tanstack/react-query';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { headers } from 'next/headers';
import { cache } from 'react';
import { appRouter } from '@/server/api/root';
import { createTRPCContext } from '@/server/api/trpc';
import { makeQueryClient } from './query-client';

const createContext = cache(async () => {
   const h = new Headers(await headers());
   h.set('x-trpc-source', 'rsc');
   return createTRPCContext({ headers: h });
});

export const getQueryClient = cache(makeQueryClient);

/** Use in server components: `await prefetch(trpc.ticket.list.queryOptions(...))`. */
export const trpc = createTRPCOptionsProxy({
   ctx: createContext,
   router: appRouter,
   queryClient: getQueryClient,
});

/** Direct server-side caller (no React Query cache). */
export const caller = appRouter.createCaller(createContext);

export function HydrateClient({ children }: { children: React.ReactNode }) {
   return <HydrationBoundary state={dehydrate(getQueryClient())}>{children}</HydrationBoundary>;
}

/** Starts a query on the server; wrap client children in <HydrateClient> to reuse the result. */
export function prefetch<TQueryFnData, TError, TData, TQueryKey extends QueryKey>(
   queryOptions: FetchQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
) {
   void getQueryClient().prefetchQuery(queryOptions);
}
