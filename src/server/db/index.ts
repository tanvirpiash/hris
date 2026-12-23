import { AsyncLocalStorage } from 'node:async_hooks';
import { PGlite } from '@electric-sql/pglite';
import { neonConfig, Pool } from '@neondatabase/serverless';
import { type ExtractTablesWithRelations, sql } from 'drizzle-orm';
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

/*
 * Tenant scope (row-level security). Inside `withOrgScope(orgId, fn)` every query made through
 * `db` runs in ONE transaction that has switched to the restricted `hris_app` role with
 * `app.org_id` set, so Postgres policies only let it see and write that company's rows. Outside a
 * scope, `db` is the owner connection (sign-in, platform admin, seed, migrations).
 */
type Scope = { tx: Db; orgId: number; open: boolean };
const scopes = ((globalThis as unknown as { __hrisScopes?: AsyncLocalStorage<Scope> }).__hrisScopes ??=
   new AsyncLocalStorage<Scope>());

/** The owner connection, never scoped (seed/reset/platform tools). */
export const rawDb = (): Db => cache.db!;

/** `db` follows the current tenant scope: the scope's transaction if one is open, else the owner. */
export const db: Db = new Proxy(cache.db, {
   get(_target, prop) {
      const scope = scopes.getStore();
      // A closed scope (e.g. work scheduled with `after()` that runs once the response is sent)
      // falls back to the owner connection.
      const target = scope?.open ? scope.tx : rawDb();
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
   },
});

/** The restricted role the policies apply to (created by the row-level security migration). */
export const APP_ROLE = 'hris_app';

/**
 * Runs `fn` with every `db` query limited to company `orgId` by row-level security. Nested calls
 * for the same company reuse the open scope; a nested call for another company is a bug.
 */
export async function withOrgScope<T>(orgId: number, fn: () => Promise<T>): Promise<T> {
   if (!Number.isInteger(orgId) || orgId <= 0) throw new Error(`Invalid company id ${orgId}`);
   const current = scopes.getStore();
   if (current?.open) {
      if (current.orgId !== orgId) throw new Error('Refusing to open a scope for another company.');
      return fn();
   }
   return rawDb().transaction(async (tx) => {
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`));
      await tx.execute(sql`select set_config('app.org_id', ${String(orgId)}, true)`);
      const scope: Scope = { tx: tx as unknown as Db, orgId, open: true };
      try {
         return await scopes.run(scope, fn);
      } finally {
         scope.open = false;
      }
   });
}

/** The company of the open scope, if any (for assertions and tests). */
export const scopedOrgId = () => {
   const scope = scopes.getStore();
   return scope?.open ? scope.orgId : null;
};

/** Close the underlying connection (CLI scripts). */
export async function closeDb() {
   await cache.pglite?.close();
   await cache.pool?.end();
   cache.db = undefined;
   cache.pglite = undefined;
   cache.pool = undefined;
}

export { schema };
