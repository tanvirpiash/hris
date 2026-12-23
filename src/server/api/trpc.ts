import { initTRPC, TRPCError } from '@trpc/server';
import { orgFromCookieHeader, requireOrg, viewerOf } from './access';
import superjson from 'superjson';
import { ZodError, z } from 'zod';
import { auth } from '@/lib/auth';
import { db, withOrgScope } from '@/server/db';

export async function createTRPCContext(opts: { headers: Headers }) {
   const session = await auth.api.getSession({ headers: opts.headers });
   return { db, session, headers: opts.headers };
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<Context>().create({
   transformer: superjson,
   errorFormatter({ shape, error }) {
      return {
         ...shape,
         data: {
            ...shape.data,
            zodError: error.cause instanceof ZodError ? z.flattenError(error.cause) : null,
         },
      };
   },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;

export const publicProcedure = t.procedure;

/** Requires a signed-in (and not banned) user; narrows `ctx.session`. */
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
   if (!ctx.session) throw new TRPCError({ code: 'UNAUTHORIZED' });
   return next({ ctx: { ...ctx, session: ctx.session, user: ctx.session.user } });
});

/** Common zod helpers. */
export const idInput = z.object({ id: z.coerce.number().int().positive() });
/**
 * Form-friendly optional id: '' / null -> null (clear), '12' -> 12.
 * An omitted key stays `undefined` so partial updates don't touch it.
 */
export const optionalId = z
   .union([z.coerce.number().int().positive(), z.literal(''), z.null()])
   .optional()
   .transform((v) => (v === undefined ? undefined : typeof v === 'number' ? v : null));

/** Optional text: trimmed; '' / null -> null (clear); omitted stays `undefined`. */
export const optionalText = z
   .string()
   .trim()
   .nullish()
   .transform((v) => (v === undefined ? undefined : v || null));

/**
 * Signed in AND inside a company: `ctx.viewer` has the active company (`orgId`), whether they're
 * HR there, and their own employee id. Every company-level query must be scoped to `viewer.orgId`.
 */
export const viewerProcedure = protectedProcedure.use(async ({ ctx, next }) => {
   const viewer = requireOrg(await viewerOf(ctx.user, orgFromCookieHeader(ctx.headers.get('cookie'))));
   // Row-level security: the whole procedure runs in one transaction as the restricted role, limited
   // to the viewer's company. tRPC's `next()` RETURNS failures instead of throwing them; rethrow so
   // the transaction rolls back (a failed mutation must not keep half its writes).
   return withOrgScope(viewer.orgId, async () => {
      const result = await next({ ctx: { ...ctx, viewer } });
      if (!result.ok) throw result.error;
      return result;
   });
});

/** Platform owner only (global `admin` role): creates companies and their first HR admin. */
export const superAdminProcedure = protectedProcedure.use(({ ctx, next }) => {
   if (ctx.user.role !== 'admin') {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the platform admin can do that.' });
   }
   return next();
});
