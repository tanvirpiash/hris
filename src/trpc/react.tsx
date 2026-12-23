'use client';
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
   createTRPCClient,
   httpBatchStreamLink,
   httpSubscriptionLink,
   loggerLink,
   splitLink,
} from '@trpc/client';
import { createTRPCContext } from '@trpc/tanstack-react-query';
import { useState } from 'react';
import superjson from 'superjson';
import type { AppRouter } from '@/server/api/root';
import { makeQueryClient } from './query-client';

export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

let browserQueryClient: QueryClient | undefined;
function getQueryClient() {
   if (typeof window === 'undefined') return makeQueryClient();
   browserQueryClient ??= makeQueryClient();
   return browserQueryClient;
}

const url = '/api/trpc';

export function TRPCReactProvider({ children }: { children: React.ReactNode }) {
   const queryClient = getQueryClient();
   const [trpcClient] = useState(() =>
      createTRPCClient<AppRouter>({
         links: [
            loggerLink({
               // Dev logs skip the live stream (one message every few seconds would drown the console).
               enabled: (op) =>
                  (process.env.NODE_ENV === 'development' && !('path' in op && op.path === 'live.events')) ||
                  (op.direction === 'down' && op.result instanceof Error),
            }),
            splitLink({
               // Live updates arrive over Server-Sent Events; queries and mutations are batched.
               condition: (op) => op.type === 'subscription',
               true: httpSubscriptionLink({ url, transformer: superjson }),
               false: httpBatchStreamLink({ url, transformer: superjson }),
            }),
         ],
      }),
   );

   return (
      <QueryClientProvider client={queryClient}>
         <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
            {children}
         </TRPCProvider>
      </QueryClientProvider>
   );
}
