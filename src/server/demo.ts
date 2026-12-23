/**
 * Demo mode (on unless DEMO_MODE=off): the "Try the demo" button on the sign-in page, the nightly
 * reset (/api/cron/reset-demo) and protection of the shared demo account.
 */
export const demoEnabled = () => process.env.DEMO_MODE !== 'off';

/** The seeded account the demo button signs in as (see seed.ts). Server-side only. */
export const demoAccount = () => ({
   username: process.env.DEMO_USERNAME ?? 'admin',
   password: process.env.SEED_ADMIN_PASSWORD ?? 'admin12345',
});
