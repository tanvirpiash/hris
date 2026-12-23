import { z } from 'zod';

/**
 * Server-side environment. `DATABASE_URL` (Neon) is optional: when it is not set
 * the app uses an embedded PGlite database stored in `PGLITE_DIR` (local dev).
 */
const schema = z.object({
   NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
   DATABASE_URL: z.url().optional(),
   PGLITE_DIR: z.string().default('./.pglite'),
   BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
   BETTER_AUTH_URL: z.url().optional(),
});

// `next build` imports route modules to collect config; runtime secrets aren't needed for that.
const isBuild = process.env.NEXT_PHASE === 'phase-production-build';

// Empty values (`DATABASE_URL=` copied from .env.example) count as "not set".
const source = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));

const parsed = schema.safeParse(
   isBuild ? { BETTER_AUTH_SECRET: 'build-time-placeholder-secret-not-used-at-runtime', ...source } : source,
);
if (!parsed.success) {
   console.error('Invalid environment variables:', z.prettifyError(parsed.error));
   throw new Error('Invalid environment variables');
}

export const env = parsed.data;
