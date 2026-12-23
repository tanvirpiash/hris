import 'server-only';
import { and, eq, gte, inArray, isNull, lt, ne } from 'drizzle-orm';
import { after } from 'next/server';
import { addDays, dateLabel, localDate } from '@/lib/calendar';
import { db } from '@/server/db';
import {
   attendance,
   attendanceCorrection,
   employee,
   member,
   notification,
   user,
   userPreference,
} from '@/server/db/schema';
import { loadRules } from '@/server/workforce/data';

export type NotificationKind =
   | 'leave_requested'
   | 'leave_decided'
   | 'correction_requested'
   | 'correction_decided'
   | 'missed_checkout'
   | 'payslip_ready'
   | 'loan_requested'
   | 'loan_decided'
   | 'loan_repaid';

type Notice = {
   /** The company the notice is about (the bell shows the active company's notices). */
   orgId: number;
   kind: NotificationKind;
   title: string;
   body?: string | null;
   href?: string | null;
   /** Only one notice per user and key is ever created. */
   dedupeKey?: string;
};

/** Sign-in accounts linked to these employees (people without an account get no notices). */
export async function usersOfEmployees(employeeIds: number[]) {
   if (!employeeIds.length) return new Map<number, string>();
   const rows = await db
      .select({ employeeId: employee.id, userId: employee.userId })
      .from(employee)
      .where(inArray(employee.id, employeeIds));
   return new Map(rows.filter((r) => r.userId).map((r) => [r.employeeId, r.userId!]));
}

/** Sign-in accounts of HR in a company (optionally leaving one user out). */
export async function hrOf(orgId: number, except?: string | null) {
   const rows = await db
      .select({ id: member.userId })
      .from(member)
      .where(
         and(
            eq(member.organizationId, orgId),
            eq(member.role, 'hr'),
            except ? ne(member.userId, except) : undefined,
         ),
      );
   return rows.map((r) => r.id);
}

/**
 * Who should hear about a request from `employeeId`: their manager when the manager can sign in,
 * otherwise HR of the employee's OWN company. Never the requester themself.
 */
export async function approversOf(employeeId: number) {
   const [me] = await db
      .select({ managerId: employee.managerId, userId: employee.userId, orgId: employee.organizationId })
      .from(employee)
      .where(eq(employee.id, employeeId))
      .limit(1);
   if (!me) return [];
   if (me.managerId) {
      const managerUser = (await usersOfEmployees([me.managerId])).get(me.managerId);
      if (managerUser && managerUser !== me.userId) return [managerUser];
   }
   return hrOf(me.orgId, me.userId);
}

/** Creates the in-app notices and, for people who opted in, sends the same notice by email. */
export async function notify(userIds: string[], notice: Notice) {
   const recipients = [...new Set(userIds)];
   if (!recipients.length) return;
   const created = await db
      .insert(notification)
      .values(
         recipients.map((userId) => ({
            userId,
            organizationId: notice.orgId,
            kind: notice.kind,
            title: notice.title,
            body: notice.body ?? null,
            href: notice.href ?? null,
            dedupeKey: notice.dedupeKey ?? null,
         })),
      )
      .onConflictDoNothing()
      .returning({ userId: notification.userId });
   if (created.length && emailConfigured()) {
      const send = () =>
         emailNotice(
            created.map((c) => c.userId),
            notice,
         );
      try {
         after(send);
      } catch {
         // Outside a request (scripts, seed): just send now.
         await send();
      }
   }
}

/* --------------------------------------------------------------------------------------------- */
/* Email (optional): Resend's HTTP API when RESEND_API_KEY and EMAIL_FROM are set.                */
/* --------------------------------------------------------------------------------------------- */

export const emailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

function appUrl() {
   const explicit = process.env.BETTER_AUTH_URL;
   if (explicit) return explicit.replace(/\/$/, '');
   const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
   return vercel ? `https://${vercel}` : 'http://localhost:3000';
}

const escape = (s: string) =>
   s.replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
   );

async function emailNotice(userIds: string[], notice: Notice) {
   const rows = await db
      .select({ email: user.email, name: user.name })
      .from(user)
      .innerJoin(userPreference, eq(userPreference.userId, user.id))
      .where(and(inArray(user.id, userIds), eq(userPreference.emailNotifications, true)));
   const link = notice.href ? `${appUrl()}${notice.href}` : appUrl();
   await Promise.all(
      rows.map(async (r) => {
         try {
            const res = await fetch('https://api.resend.com/emails', {
               method: 'POST',
               headers: {
                  Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                  'Content-Type': 'application/json',
               },
               body: JSON.stringify({
                  from: process.env.EMAIL_FROM,
                  to: r.email,
                  subject: notice.title,
                  text: `Hi ${r.name},\n\n${notice.title}\n${notice.body ?? ''}\n\nOpen HRIS: ${link}\n`,
                  html: `<p>Hi ${escape(r.name)},</p><p><strong>${escape(notice.title)}</strong></p>${
                     notice.body ? `<p>${escape(notice.body)}</p>` : ''
                  }<p><a href="${escape(link)}">Open in HRIS</a></p>`,
               }),
               signal: AbortSignal.timeout(8000),
            });
            if (!res.ok)
               console.warn(`[notify] email to ${r.email} failed: ${res.status} ${await res.text()}`);
         } catch (err) {
            console.warn(`[notify] email to ${r.email} failed:`, err);
         }
      }),
   );
}

/* --------------------------------------------------------------------------------------------- */
/* Reminders                                                                                      */
/* --------------------------------------------------------------------------------------------- */

/**
 * "You didn't check out on …" for the employee's last two weeks. Runs when they load their
 * notifications (no scheduler needed); the dedupe key makes it one reminder per day.
 * Days with a correction already sent (pending or approved) are skipped.
 */
export async function remindMissedCheckouts(orgId: number, employeeId: number, userId: string) {
   const rules = await loadRules(orgId);
   const today = localDate(new Date(), rules.timezone);
   const open = await db
      .select({ date: attendance.date })
      .from(attendance)
      .where(
         and(
            eq(attendance.employeeId, employeeId),
            gte(attendance.date, addDays(today, -14)),
            lt(attendance.date, today),
            isNull(attendance.checkOut),
         ),
      );
   if (!open.length) return;
   const fixed = await db
      .select({ date: attendanceCorrection.date })
      .from(attendanceCorrection)
      .where(
         and(
            eq(attendanceCorrection.employeeId, employeeId),
            inArray(attendanceCorrection.status, ['pending', 'approved']),
            inArray(
               attendanceCorrection.date,
               open.map((o) => o.date),
            ),
         ),
      );
   const skip = new Set(fixed.map((f) => f.date));
   for (const { date } of open) {
      if (skip.has(date)) continue;
      await notify([userId], {
         orgId,
         kind: 'missed_checkout',
         title: `You didn’t check out on ${dateLabel(date)}`,
         body: 'Request a correction so your hours are counted.',
         href: `/attendance?tab=corrections&fix=${date}`,
         dedupeKey: `missed-checkout:${date}`,
      });
   }
}
