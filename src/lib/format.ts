import { format, formatDistanceStrict } from 'date-fns';

type DateLike = Date | string | number | null | undefined;

const toDate = (d: DateLike) => (d == null ? null : d instanceof Date ? d : new Date(d));

/** e.g. "Dec 22, 2026, 6:30 PM" */
export function formatDateTime(d: DateLike) {
   const date = toDate(d);
   return date ? format(date, 'PP p') : '—';
}

/** e.g. "Dec 22, 2026" */
export function formatDate(d: DateLike) {
   const date = toDate(d);
   return date ? format(date, 'PP') : '—';
}

/** Time a ticket has been waiting: created → closed (or now). e.g. "3 days" */
export function waitingTime(createdAt: DateLike, closedAt?: DateLike) {
   const from = toDate(createdAt);
   if (!from) return '—';
   return formatDistanceStrict(from, toDate(closedAt) ?? new Date());
}

/** 26.5 → "1.1 days", 5 → "5 hrs" */
export function formatHours(hours: number | null | undefined) {
   if (hours == null) return '—';
   if (hours >= 24) return `${Math.round((hours / 24) * 10) / 10} days`;
   return `${Math.round(hours * 10) / 10} hrs`;
}

export function formatBytes(bytes: number) {
   if (bytes < 1024) return `${bytes} B`;
   if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
   return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function initials(name: string | null | undefined) {
   if (!name) return '?';
   return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
}
