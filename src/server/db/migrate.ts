/**
 * Applies SQL migrations from ./drizzle to the configured database
 * (Neon when DATABASE_URL is set — via DATABASE_URL_UNPOOLED if present — otherwise local PGlite).
 *
 *   bun run db:migrate
 */

import { Pool } from '@neondatabase/serverless';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import { migrate as migrateNeon } from 'drizzle-orm/neon-serverless/migrator';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import { closeDb, db, usingPglite } from './index';

const migrationsFolder = './drizzle';

export async function runMigrations() {
   if (usingPglite) {
      await migratePglite(db as unknown as PgliteDatabase, { migrationsFolder });
   } else {
      // Migrations use Neon's direct (unpooled) connection when available: DDL + advisory locks
      // don't belong on the PgBouncer pooler.
      const pool = new Pool({
         connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL,
      });
      try {
         await migrateNeon(drizzleNeon({ client: pool }), { migrationsFolder });
      } finally {
         await pool.end();
      }
   }
}

if (import.meta.main) {
   runMigrations()
      .finally(closeDb)
      .then(() => {
         console.log('✅ Migrations applied');
         process.exit(0);
      })
      .catch((err: unknown) => {
         console.error('❌ Migration failed', err);
         process.exit(1);
      });
}
