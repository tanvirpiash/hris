import { demoResetEnabled, resetDatabase } from '@/server/db/reset';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Nightly demo reset, called by Vercel Cron (see vercel.json) at 00:00 Asia/Dhaka.
 * Vercel sends `Authorization: Bearer <CRON_SECRET>`; without a configured secret the route stays closed.
 * Set DEMO_MODE=off to disable the reset without removing the cron job.
 */
export async function GET(request: Request) {
   const secret = process.env.CRON_SECRET;
   if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
      return new Response('Unauthorized', { status: 401 });
   }
   if (!demoResetEnabled()) return Response.json({ skipped: 'DEMO_MODE is off' });

   const result = await resetDatabase();
   console.log(`[cron] demo reset: ${result.tables} tables in ${result.ms} ms`);
   return Response.json({ ok: true, ...result });
}
