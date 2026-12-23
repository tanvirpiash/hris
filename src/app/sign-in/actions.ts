'use server';

import { APIError } from 'better-auth/api';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { seed } from '@/server/db/seed';
import { demoAccount, demoEnabled } from '@/server/demo';

/**
 * "Try the demo": signs in as the shared demo account. The password never leaves the server;
 * the session cookie is set by Better Auth's `nextCookies` plugin.
 */
export async function signInAsDemo(): Promise<{ ok: true } | { ok: false; error: string }> {
   if (!demoEnabled()) return { ok: false, error: 'The demo is not available.' };
   const { username, password } = demoAccount();
   try {
      // Fresh / never-reset database: load the demo data first. `seed` only runs on an EMPTY
      // database (it is a no-op as soon as any user exists), so it can never overwrite real data.
      await seed({ quiet: true }).catch((err: unknown) => {
         // A concurrent click may have seeded at the same time (unique violation) — fine.
         console.warn('[demo] seed skipped:', err instanceof Error ? err.message : err);
      });
      await auth.api.signInUsername({ body: { username, password }, headers: await headers() });
      return { ok: true };
   } catch (err) {
      const message =
         err instanceof APIError ? err.message : 'The demo account is being reset. Try again in a minute.';
      return { ok: false, error: message };
   }
}
