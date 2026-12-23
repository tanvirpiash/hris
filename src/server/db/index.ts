import { PGlite } from '@electric-sql/pglite';
import { neonConfig, Pool } from '@neondatabase/serverless';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import { drizzle as drizzleNeon } from 'drizzle-orm/neon-serverless';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { env } from '@/env';
import * as schema from './schema';

export type Schema = typeof schema;
export type Db = PgDatabase<PgQueryResultHKT, Schema, ExtractTablesWithRelations<Schema>>;

export const usingPglite = !env.DATABASE_URL;

type DbCache = { db?: Db; pglite?: PGlite; pool?: Pool };
// Cache on globalThis so Next.js dev (HMR + separate module graphs) never opens the
// PGlite data directory twice in one process.
const globalCache = globalThis as unknown as { __ticketingDb?: DbCache };
globalCache.__ticketingDb ??= {};
const cache: DbCache = globalCache.__ticketingDb;

function createDb(): Db {
   if (env.DATABASE_URL) {
      neonConfig.webSocketConstructor ??= globalThis.WebSocket;
      cache.pool = new Pool({ connectionString: env.DATABASE_URL });
      return drizzleNeon({ client: cache.pool, schema, casing: 'snake_case' }) as unknown as Db;
   }
   cache.pglite = new PGlite(env.PGLITE_DIR);
   return drizzlePglite({ client: cache.pglite, schema, casing: 'snake_case' }) as unknown as Db;
}

cache.db ??= createDb();
export const db: Db = cache.db;

/** Close the underlying connection (CLI scripts). */
export async function closeDb() {
   await cache.pglite?.close();
   await cache.pool?.end();
   cache.db = undefined;
   cache.pglite = undefined;
   cache.pool = undefined;
}

export { schema };
