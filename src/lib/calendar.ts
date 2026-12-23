/**
 * Work-calendar rules as pure functions (no database), shared by the server and the browser.
 * Dates are ISO "YYYY-MM-DD" strings in the company's local time zone; times are "HH:MM".
 */

export type Rules = {
   /** 0 = Sunday … 6 = Saturday */
   workDays: number[];
   officeStart: string;
   officeEnd: string;
   graceMinutes: number;
   fullDayHours: number;
   timezone: string;
};

export type DayStatus =
   | 'present'
   | 'late'
   | 'absent'
   | 'leave'
   | 'holiday'
   | 'weekend'
   | 'upcoming'
   | 'today';

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date of an instant in `timezone`. */
export function localDate(at: Date, timezone: string) {
   const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
   }).format(at);
   return parts; // en-CA formats as YYYY-MM-DD
}

/** Minutes since local midnight of an instant in `timezone`. */
export function localMinutes(at: Date, timezone: string) {
   const [h, m] = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
   })
      .format(at)
      .split(':')
      .map(Number) as [number, number];
   return h * 60 + m;
}

/** The instant a local date + "minutes since midnight" falls on in `timezone`. */
export function zonedInstant(date: string, minutes: number, timezone: string) {
   const [y, m, d] = date.split('-').map(Number) as [number, number, number];
   const naive = Date.UTC(y, m - 1, d, 0, minutes);
   // How far the zone's wall clock is from UTC at that moment, then shift back by it.
   const wall = new Date(naive);
   const localDay = localDate(wall, timezone);
   const dayShift = (Date.parse(`${localDay}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 60_000;
   const offset = dayShift + localMinutes(wall, timezone) - minutes;
   return new Date(naive - offset * 60_000);
}

/** "HH:MM" → minutes since midnight. */
export const minutesOf = (hhmm: string) => {
   const [h = 0, m = 0] = hhmm.split(':').map(Number);
   return h * 60 + m;
};
export const hhmm = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(Math.round(minutes % 60))}`;

/** Day of week of an ISO date (0 = Sunday), independent of the machine's time zone. */
export const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

export function addDays(iso: string, days: number) {
   const d = new Date(`${iso}T00:00:00Z`);
   d.setUTCDate(d.getUTCDate() + days);
   return d.toISOString().slice(0, 10);
}

/** Every date from `start` to `end`, inclusive. */
export function* eachDate(start: string, end: string) {
   for (let d = start; d <= end; d = addDays(d, 1)) yield d;
}

export const monthRange = (month: string) => {
   const [y, m] = month.split('-').map(Number) as [number, number];
   const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
   return { start: `${month}-01`, end: `${month}-${pad(last)}` };
};

export const isWorkDay = (iso: string, rules: Pick<Rules, 'workDays'>, holidays: ReadonlySet<string>) =>
   rules.workDays.includes(weekdayOf(iso)) && !holidays.has(iso);

/** Working days a leave covers: weekends and holidays don't count; a half day counts 0.5. */
export function leaveDays(
   start: string,
   end: string,
   halfDay: boolean,
   rules: Pick<Rules, 'workDays'>,
   holidays: ReadonlySet<string>,
) {
   if (end < start) return 0;
   let n = 0;
   for (const d of eachDate(start, end)) if (isWorkDay(d, rules, holidays)) n++;
   return halfDay && start === end ? n * 0.5 : n;
}

/** A check-in is late after office start + grace. */
export const isLate = (checkIn: Date, rules: Rules) =>
   localMinutes(checkIn, rules.timezone) > minutesOf(rules.officeStart) + rules.graceMinutes;

/** Hours between check-in and check-out (or `now` while still checked in). */
export const workedHours = (checkIn: Date, checkOut: Date | null, now = new Date()) =>
   Math.max(0, ((checkOut ?? now).getTime() - checkIn.getTime()) / 3_600_000);

/**
 * What a day was for an employee. Order matters: a holiday or a weekend stays that even if someone
 * came in; an approved leave beats "absent"; a check-in makes it present or late.
 */
export function dayStatus(opts: {
   date: string;
   today: string;
   rules: Rules;
   holidays: ReadonlySet<string>;
   onLeave: boolean;
   checkIn: Date | null;
}): DayStatus {
   const { date, today, rules, holidays, onLeave, checkIn } = opts;
   if (holidays.has(date)) return 'holiday';
   if (!rules.workDays.includes(weekdayOf(date))) return 'weekend';
   if (onLeave) return 'leave';
   if (checkIn) return isLate(checkIn, rules) ? 'late' : 'present';
   if (date > today) return 'upcoming';
   if (date === today) return 'today';
   return 'absent';
}

/** "23 Dec 2026" for an ISO date, the same on every machine (no time-zone shift). */
export const dateLabel = (iso: string) =>
   new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
   });

/** Days from `start` to `end` as "23 Dec 2026" or "23 – 26 Dec 2026"-style text. */
export const rangeLabel = (start: string, end: string) =>
   start === end ? dateLabel(start) : `${dateLabel(start)} – ${dateLabel(end)}`;
