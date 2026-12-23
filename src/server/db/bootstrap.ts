/**
 * Production bootstrap: creates the PLATFORM ADMIN account in an EMPTY database (no demo company;
 * use `db:seed` for that). The platform admin then creates companies and their first HR admin on
 * the Platform page; HR adds employees from the Directory.
 *
 *   ADMIN_PASSWORD='…' [ADMIN_USERNAME=superadmin] [ADMIN_EMAIL=…] [ADMIN_NAME=…] bun run db:bootstrap
 *
 * Run against Neon by loading the production env, e.g.
 *   vercel env pull .env.production.local --environment=production
 *   ADMIN_PASSWORD='…' bun --env-file=.env.production.local run db:bootstrap
 */
import { count } from 'drizzle-orm';
import { closeDb, db } from './index';
import * as s from './schema';
import { createUser } from '../accounts';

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
   const username = process.env.ADMIN_USERNAME ?? 'superadmin';
   await createUser({
      name: process.env.ADMIN_NAME ?? 'Platform admin',
      username,
      email: process.env.ADMIN_EMAIL ?? `${username}@example.com`,
      password,
      role: 'admin',
   });
   console.log(`✅ Created platform admin "${username}". Sign in and create the first company on /platform.`);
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
