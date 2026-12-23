/**
 * Demo mode (on unless DEMO_MODE=off): the "Demo as HR / employee" buttons on the sign-in page, the nightly
 * reset (/api/cron/reset-demo) and protection of the shared demo account.
 */
export const demoEnabled = () => process.env.DEMO_MODE !== 'off';

export type DemoRole = 'hr' | 'employee';

/** The seeded accounts the demo buttons sign in as (see seed.ts). Server-side only. */
export const demoAccount = (role: DemoRole = 'hr') =>
   role === 'employee'
      ? {
           username: process.env.DEMO_EMPLOYEE_USERNAME ?? 'employee',
           password: process.env.SEED_USER_PASSWORD ?? 'password123',
        }
      : {
           username: process.env.DEMO_USERNAME ?? 'admin',
           password: process.env.SEED_ADMIN_PASSWORD ?? 'admin12345',
        };

/** Both shared demo usernames: visitors may not change these accounts. */
export const demoUsernames = () => new Set([demoAccount('hr').username, demoAccount('employee').username]);
