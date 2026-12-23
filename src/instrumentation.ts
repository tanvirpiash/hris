/**
 * Runs once when the Next.js server starts. In local development with the
 * embedded PGlite database we apply migrations and seed demo data automatically,
 * so `bun run dev` works with zero setup. (On Neon, run `bun run db:migrate` instead.)
 */
export async function register() {
   if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.DATABASE_URL) return;
   const { bootstrapLocalDb } = await import('./instrumentation-node');
   await bootstrapLocalDb();
}
