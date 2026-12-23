import { closeDb } from './server/db';
import { runMigrations } from './server/db/migrate';
import { seed } from './server/db/seed';

/** Local PGlite bootstrap: migrate, seed demo data, and close cleanly on shutdown. */
export async function bootstrapLocalDb() {
   await runMigrations();
   const seeded = await seed({ quiet: true });

   // PGlite is an embedded database: close it cleanly on Ctrl+C / kill, otherwise an
   // interrupted write can leave ./.pglite unreadable.
   for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.once(signal, () => {
         void closeDb().finally(() => process.exit(0));
      });
   }

   if (seeded) console.log('🌱 Local PGlite database seeded (admin / admin12345, noc / password123)');
}
