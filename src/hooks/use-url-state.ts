'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

type Patch = Record<string, string | null | undefined>;

/**
 * URL search-param state without extra dependencies.
 *
 * Reads with Next's `useSearchParams`; `setParams` merges a patch into the current query
 * (`null` / `undefined` / `''` removes a key) and updates the URL with `history.replaceState`.
 * Next.js keeps `useSearchParams` in sync with the native History API, so this is a shallow
 * update: no navigation, no server round-trip, no scroll jump.
 */
export function useUrlState() {
   const searchParams = useSearchParams();

   const setParams = useCallback((patch: Patch) => {
      const url = new URL(window.location.href);
      for (const [key, value] of Object.entries(patch)) {
         if (value == null || value === '') url.searchParams.delete(key);
         else url.searchParams.set(key, value);
      }
      // `null` state: Next.js ignores history entries carrying its own internal state, so passing
      // `history.state` here would skip the useSearchParams sync.
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
   }, []);

   return [searchParams, setParams] as const;
}

/** Narrows a raw param to one of the allowed literals (or null when missing / unknown). */
export function parseLiteral<const T extends string>(allowed: readonly T[], raw: string | null): T | null {
   return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
}
