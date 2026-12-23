import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { admin, username } from 'better-auth/plugins';
import { env } from '@/env';
import { db } from '@/server/db';
import { eq } from 'drizzle-orm';
import * as schema from '@/server/db/schema/auth';
import { demoEnabled, demoUsernames } from '@/server/demo';

/** Admin endpoints that would let one demo visitor lock everyone else out of the shared account. */
const DEMO_PROTECTED_ADMIN_PATHS = new Set([
   '/admin/set-user-password',
   '/admin/set-role',
   '/admin/ban-user',
   '/admin/remove-user',
   '/admin/update-user',
   '/admin/impersonate-user',
]);

const forbidden = () => {
   throw new APIError('FORBIDDEN', { message: 'The shared demo account can’t be changed.' });
};

/** In demo mode, block changes to the shared demo accounts (they are reset nightly anyway). */
const protectDemoAccount = createAuthMiddleware(async (ctx) => {
   if (!demoEnabled()) return;
   const protectedNames = demoUsernames();

   if (DEMO_PROTECTED_ADMIN_PATHS.has(ctx.path)) {
      const userId = (ctx.body as { userId?: unknown } | undefined)?.userId;
      if (typeof userId !== 'string') return;
      const [target] = await db
         .select({ username: schema.user.username })
         .from(schema.user)
         .where(eq(schema.user.id, userId))
         .limit(1);
      if (target?.username && protectedNames.has(target.username)) forbidden();
      return;
   }

   if (ctx.path === '/change-password' || ctx.path === '/change-email' || ctx.path === '/update-user') {
      // Hooks run before the endpoint resolves the session, so load it here.
      const session = await getSessionFromCtx(ctx);
      const name = session && 'username' in session.user ? session.user.username : null;
      if (typeof name === 'string' && protectedNames.has(name)) forbidden();
   }
});

const https = (host: string | undefined) => (host ? `https://${host}` : undefined);

/**
 * Public URL of this deployment. Explicit BETTER_AUTH_URL wins; on Vercel it is derived from the
 * system env vars (production domain for production, the branch/deployment URL for previews).
 */
const baseURL =
   env.BETTER_AUTH_URL ??
   (process.env.VERCEL_ENV === 'production'
      ? https(process.env.VERCEL_PROJECT_PRODUCTION_URL)
      : https(process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL));

/** Every URL a Vercel deployment can be reached at (production domain, branch alias, unique URL). */
const trustedOrigins = [
   process.env.VERCEL_PROJECT_PRODUCTION_URL,
   process.env.VERCEL_BRANCH_URL,
   process.env.VERCEL_URL,
]
   .map(https)
   .filter((u): u is string => Boolean(u));

export const auth = betterAuth({
   secret: env.BETTER_AUTH_SECRET,
   baseURL,
   trustedOrigins,
   database: drizzleAdapter(db, { provider: 'pg', schema }),
   emailAndPassword: {
      enabled: true,
      // Internal tool: accounts are created by an admin (bun run db:bootstrap), not self sign-up.
      disableSignUp: true,
      minPasswordLength: 8,
   },
   session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // refresh daily
      // Short cache: the nightly demo reset deletes sessions, stale cookies must expire quickly.
      cookieCache: { enabled: true, maxAge: 60 },
   },
   hooks: { before: protectDemoAccount },
   plugins: [username(), admin({ defaultRole: 'user', adminRoles: ['admin'] }), nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export type AuthUser = Session['user'];
