import { initTRPC, TRPCError } from '@trpc/server';
import { viewerOf } from './access';
import superjson from 'superjson';
import { ZodError, z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/server/db';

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

/** Requires the `admin` role (HR) via the Better Auth admin plugin. */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
   if (ctx.user.role !== 'admin') {
      throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
   }
   return next();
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

/** Signed in, with `ctx.viewer` (HR flag and the viewer's own employee id) for access checks. */
export const viewerProcedure = protectedProcedure.use(async ({ ctx, next }) => {
   return next({ ctx: { ...ctx, viewer: await viewerOf(ctx.user) } });
});
