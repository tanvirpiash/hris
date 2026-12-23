import { defaultShouldDehydrateQuery, QueryClient } from '@tanstack/react-query';
import superjson from 'superjson';

export function makeQueryClient() {
   return new QueryClient({
      defaultOptions: {
         // Data is pushed fresh over SSE (see useLiveUpdates), so queries never refetch on their own.
         queries: { staleTime: Infinity, refetchOnWindowFocus: false },
         dehydrate: {
            serializeData: superjson.serialize,
            shouldDehydrateQuery: (query) =>
               defaultShouldDehydrateQuery(query) || query.state.status === 'pending',
         },
         hydrate: { deserializeData: superjson.deserialize },
      },
   });
}
