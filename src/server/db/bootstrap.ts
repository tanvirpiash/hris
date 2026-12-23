/**
 * Production bootstrap: creates the first HR admin account in an EMPTY database (no demo
 * company; use `db:seed` for that). HR then adds employees from the Directory.
 *
 *   ADMIN_PASSWORD='…' [ADMIN_USERNAME=admin] [ADMIN_EMAIL=…] [ADMIN_NAME=…] bun run db:bootstrap
 *
 * Run against Neon by loading the production env, e.g.
 *   vercel env pull .env.production.local --environment=production
 *   ADMIN_PASSWORD='…' bun --env-file=.env.production.local run db:bootstrap
 */
import { count } from 'drizzle-orm';
import { closeDb, db } from './index';
import * as s from './schema';
import { createUser } from './seed';

async function bootstrap() {
   const password = process.env.ADMIN_PASSWORD;
   if (!password || password.length < 12) {
      throw new Error('Set ADMIN_PASSWORD (at least 12 characters).');
   }
   const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(s.user);
   if (n > 0) {
      console.log('ℹ️  Users already exist — nothing to do.');
      return;
   }
   const username = process.env.ADMIN_USERNAME ?? 'admin';
   await createUser({
      name: process.env.ADMIN_NAME ?? 'Administrator',
      username,
      email: process.env.ADMIN_EMAIL ?? `${username}@example.com`,
      password,
      role: 'admin',
   });
   console.log(`✅ Created HR admin "${username}". Sign in and add employees from the Directory.`);
}

if (import.meta.main) {
   bootstrap()
      .finally(closeDb)
      .then(() => process.exit(0))
      .catch((err: unknown) => {
         console.error('❌ Bootstrap failed:', err instanceof Error ? err.message : err);
         process.exit(1);
      });
}
