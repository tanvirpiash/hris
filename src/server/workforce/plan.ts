/**
 * Pure demo-data helpers (no database, no server-only): used by the seed script (plain Bun) and by
 * the server when it fills in today's demo check-ins.
 */
import { minutesOf, type Rules, zonedInstant } from '../../lib/calendar';

export const DEFAULT_RULES: Rules = {
   workDays: [0, 1, 2, 3, 4],
   officeStart: '09:00',
   officeEnd: '18:00',
   graceMinutes: 15,
   fullDayHours: 8,
   timezone: 'Asia/Dhaka',
};

// ---------------------------------------------------------------------------------------------
// Demo attendance: deterministic arrival / leaving times per employee and day
// ---------------------------------------------------------------------------------------------

function hash(n: number, s: string) {
   let h = 2166136261 ^ n;
   for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
   return (h >>> 0) / 4_294_967_296;
}

/**
 * When a demo employee arrives and leaves on a working day (null = absent). Most arrive within
 * the grace period, some are late, a few don't come in. Same answer every time for the same day.
 */
export function plannedDay(employeeId: number, date: string, rules: Rules) {
   const r = (k: string) => hash(employeeId, `${date}:${k}`);
   if (r('absent') < 0.04) return null;
   const start = minutesOf(rules.officeStart);
   const lateRoll = r('late');
   const arrive =
      lateRoll < 0.15
         ? start + rules.graceMinutes + 1 + Math.floor(r('lateBy') * 70)
         : start - 25 + Math.floor(r('in') * (25 + rules.graceMinutes));
   const leave = minutesOf(rules.officeEnd) - 20 + Math.floor(r('out') * 95);
   return {
      checkIn: zonedInstant(date, arrive, rules.timezone),
      checkOut: zonedInstant(date, leave, rules.timezone),
   };
}
