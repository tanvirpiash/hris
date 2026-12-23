import { defineConfig } from 'drizzle-kit';

const url = process.env.DATABASE_URL;

export default defineConfig({
   schema: './src/server/db/schema/index.ts',
   out: './drizzle',
   dialect: 'postgresql',
   casing: 'snake_case',
   ...(url
      ? { dbCredentials: { url } }
      : { driver: 'pglite', dbCredentials: { url: process.env.PGLITE_DIR ?? './.pglite' } }),
});
