/**
 * Demo work rules, leave types, holidays, a year of leave history and 90 days of attendance for
 * the demo company. Deterministic, synthetic, and safe to run in a plain Bun script (no server-only).
 */
import {
   addDays,
   dateLabel,
   eachDate,
   hhmm,
   isWorkDay,
   leaveDays,
   localDate,
   zonedInstant,
} from '../../lib/calendar';
import { eq, inArray } from 'drizzle-orm';
import type { Db } from '../db';
import {
   attendance,
   attendanceCorrection,
   employee,
   holiday,
   leaveRequest,
   leaveType,
   loan,
   loanRepayment,
   notification,
   orgSetting,
   salaryStructure,
} from '../db/schema';
import { DEFAULT_RULES, plannedDay } from '../workforce/plan';

/** Bangladesh Labour Act-style leave set. */
const LEAVE_TYPES = [
   { code: 'casual', name: 'Casual leave', yearlyAllowance: 10, color: '#5B3FA8', sortOrder: 1 },
   { code: 'sick', name: 'Sick leave', yearlyAllowance: 14, color: '#E0758A', sortOrder: 2 },
   { code: 'annual', name: 'Annual leave', yearlyAllowance: 18, color: '#2A9D8F', sortOrder: 3 },
   {
      code: 'maternity',
      name: 'Maternity leave',
      yearlyAllowance: 112,
      onlyFor: 'female' as const,
      color: '#F2A65A',
      sortOrder: 4,
   },
   {
      code: 'paternity',
      name: 'Paternity leave',
      yearlyAllowance: 5,
      onlyFor: 'male' as const,
      color: '#3B6FD8',
      sortOrder: 5,
   },
   {
      code: 'unpaid',
      name: 'Unpaid leave',
      yearlyAllowance: null,
      paid: false,
      color: '#8A8194',
      sortOrder: 6,
   },
];

/**
 * Public holidays. Fixed-date ones are exact; lunar ones (Eid, Ashura, Durga Puja, …) move every
 * year, so these dates are approximate and HR can adjust them in Settings.
 */
const HOLIDAYS: Record<number, [string, string][]> = {
   2026: [
      ['02-21', 'Language Martyrs’ Day'],
      ['03-20', 'Eid-ul-Fitr'],
      ['03-21', 'Eid-ul-Fitr'],
      ['03-22', 'Eid-ul-Fitr'],
      ['03-26', 'Independence Day'],
      ['04-14', 'Pohela Boishakh (Bengali New Year)'],
      ['05-01', 'May Day'],
      ['05-27', 'Eid-ul-Adha'],
      ['05-28', 'Eid-ul-Adha'],
      ['05-29', 'Eid-ul-Adha'],
      ['06-26', 'Ashura'],
      ['08-26', 'Eid-e-Miladunnabi'],
      ['09-04', 'Janmashtami'],
      ['10-20', 'Durga Puja (Bijoya Dashami)'],
      ['12-16', 'Victory Day'],
      ['12-25', 'Christmas Day'],
   ],
   2027: [
      ['02-21', 'Language Martyrs’ Day'],
      ['03-09', 'Eid-ul-Fitr'],
      ['03-10', 'Eid-ul-Fitr'],
      ['03-11', 'Eid-ul-Fitr'],
      ['03-26', 'Independence Day'],
      ['04-14', 'Pohela Boishakh (Bengali New Year)'],
      ['05-01', 'May Day'],
      ['05-16', 'Eid-ul-Adha'],
      ['05-17', 'Eid-ul-Adha'],
      ['05-18', 'Eid-ul-Adha'],
      ['06-15', 'Ashura'],
      ['08-15', 'Eid-e-Miladunnabi'],
      ['08-25', 'Janmashtami'],
      ['10-09', 'Durga Puja (Bijoya Dashami)'],
      ['12-16', 'Victory Day'],
      ['12-25', 'Christmas Day'],
   ],
};

const REASONS = {
   casual: [
      'Family event',
      'Personal errand',
      'Moving house',
      'Visiting family in my home district',
      'Bank and land office work',
   ],
   sick: ['Fever', 'Doctor’s appointment', 'Dental treatment', 'Recovering from flu', 'Migraine'],
   annual: [
      'Family trip to Cox’s Bazar',
      'Holiday in Sylhet',
      'Sister’s wedding',
      'Annual vacation',
      'Trip to Sajek Valley',
   ],
   unpaid: ['Extended family matter'],
};

function createRandom(seed: number) {
   let a = seed >>> 0;
   const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
   };
   return {
      int: (min: number, max: number) => Math.floor(min + next() * (max - min + 1)),
      chance: (p: number) => next() < p,
      pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)]!,
   };
}

/** Monthly gross (BDT) split the usual way: 60% basic, 30% house rent, 5% medical, rest conveyance. */
const split = (gross: number) => {
   const basic = Math.round((gross * 0.6) / 100) * 100;
   const houseRent = Math.round((gross * 0.3) / 100) * 100;
   const medical = Math.round((gross * 0.05) / 100) * 100;
   return { basic, houseRent, medical, conveyance: gross - basic - houseRent - medical };
};
/** Rough monthly TDS for the demo: 10% of what's above 50,000. */
const taxOn = (gross: number) => Math.max(0, Math.round(((gross - 50_000) * 0.1) / 100) * 100);

/**
 * What every new company starts with: default work rules, the standard leave types and this and
 * next year's public holidays (Bangladesh). HR can change all of it in Settings.
 */
export async function setupCompanyDefaults(db: Db, orgId: number, now = new Date()) {
   const rules = DEFAULT_RULES;
   const year = Number(localDate(now, rules.timezone).slice(0, 4));
   await db
      .insert(orgSetting)
      .values({ organizationId: orgId, ...rules })
      .onConflictDoNothing();
   const types = await db
      .insert(leaveType)
      .values(LEAVE_TYPES.map((t) => ({ ...t, organizationId: orgId })))
      .returning();
   const holidayRows = [year, year + 1].flatMap((y) =>
      (HOLIDAYS[y] ?? []).map(([md, name]) => ({ organizationId: orgId, date: `${y}-${md}`, name })),
   );
   if (holidayRows.length) await db.insert(holiday).values(holidayRows).onConflictDoNothing();
   return { types, holidays: holidayRows };
}

export async function seedWorkforce(
   db: Db,
   orgId: number,
   demoAccounts: { hrEmployeeId: number; staffEmployeeId: number },
   now = new Date(),
) {
   const rules = DEFAULT_RULES;
   const r = createRandom(20_260_101);
   const today = localDate(now, rules.timezone);
   const year = Number(today.slice(0, 4));

   const defaults = await setupCompanyDefaults(db, orgId, now);
   // The demo company charges 5% a year on salary loans (the default for a new company is 0%).
   await db.update(orgSetting).set({ loanInterestPercent: 5 }).where(eq(orgSetting.organizationId, orgId));
   const typeId = Object.fromEntries(defaults.types.map((t) => [t.code, t.id])) as Record<string, number>;
   const holidayRows = defaults.holidays;
   const holidays = new Set(holidayRows.map((h) => h.date));

   const people = await db
      .select({
         id: employee.id,
         joiningDate: employee.joiningDate,
         managerId: employee.managerId,
         status: employee.status,
         designation: employee.designation,
      })
      .from(employee)
      .where(eq(employee.organizationId, orgId));

   // --- Leave: past approved history this year, some rejected, some upcoming pending requests.
   const requests: (typeof leaveRequest.$inferInsert)[] = [];
   const taken = new Map<number, string[][]>(); // employeeId → [start, end] ranges
   const yearStart = `${year}-01-01`;
   const workDaysBetween = (from: string, to: string) =>
      [...eachDate(from, to)].filter((d) => isWorkDay(d, rules, holidays));
   const free = (empId: number, start: string, end: string) =>
      !(taken.get(empId) ?? []).some(([s, e]) => start <= e! && end >= s!);

   const add = (
      empId: number,
      code: keyof typeof REASONS,
      start: string,
      length: number,
      status: 'approved' | 'pending' | 'rejected',
      deciderId: number | null,
   ) => {
      const days = workDaysBetween(start, addDays(start, 40)).slice(0, length);
      if (days.length < length) return;
      const end = days.at(-1)!;
      const first = days[0]!;
      if (!free(empId, first, end)) return;
      const halfDay = length === 1 && code === 'casual' && r.chance(0.25);
      const count = leaveDays(first, end, halfDay, rules, holidays);
      requests.push({
         employeeId: empId,
         leaveTypeId: typeId[code]!,
         startDate: first,
         endDate: end,
         halfDay,
         days: count,
         reason: r.pick(REASONS[code]),
         status,
         decidedById: status === 'pending' ? null : deciderId,
         decidedAt: status === 'pending' ? null : new Date(`${first}T04:00:00Z`),
         decisionNote:
            status === 'rejected'
               ? r.pick(['Busy release week, please pick other dates', 'Team already short that week'])
               : null,
         // Asked 3–14 days before it starts, but never in the future (upcoming requests).
         createdAt: new Date(
            Math.min(
               Date.parse(`${addDays(first, -r.int(3, 14))}T05:00:00Z`),
               now.getTime() - r.int(1, 72) * 3_600_000,
            ),
         ),
      });
      taken.set(empId, [...(taken.get(empId) ?? []), [first, end]]);
   };

   const pastWorkDays = workDaysBetween(yearStart, addDays(today, -1));
   for (const p of people) {
      if (p.status === 'resigned') continue;
      const decider = p.managerId ?? demoAccounts.hrEmployeeId;
      const eligible = pastWorkDays.filter((d) => d >= p.joiningDate);
      if (eligible.length < 20) continue;
      for (let i = r.int(1, 3); i > 0; i--)
         add(p.id, 'casual', r.pick(eligible), r.int(1, 2), 'approved', decider);
      for (let i = r.int(0, 2); i > 0; i--)
         add(p.id, 'sick', r.pick(eligible), r.int(1, 3), 'approved', decider);
      if (r.chance(0.6)) add(p.id, 'annual', r.pick(eligible), r.int(3, 6), 'approved', decider);
      if (r.chance(0.12)) add(p.id, 'casual', r.pick(eligible), 1, 'rejected', decider);
      if (r.chance(0.06)) add(p.id, 'unpaid', r.pick(eligible), r.int(1, 3), 'approved', decider);
   }
   // A few people are on leave right now, so the daily view shows it.
   for (const p of people.filter((x) => x.status === 'active').slice(5, 8)) {
      add(p.id, 'sick', addDays(today, -1), 3, 'approved', p.managerId ?? demoAccounts.hrEmployeeId);
   }
   // Upcoming requests waiting for a decision (HR sees them all; managers see their team's).
   const upcoming = workDaysBetween(addDays(today, 3), addDays(today, 45));
   for (const p of people.filter((x) => x.status === 'active' && x.id !== demoAccounts.hrEmployeeId)) {
      if (r.chance(0.16))
         add(
            p.id,
            r.pick(['casual', 'annual', 'annual'] as const),
            r.pick(upcoming),
            r.int(1, 5),
            'pending',
            null,
         );
   }
   // The demo employee: some history and one request waiting.
   add(demoAccounts.staffEmployeeId, 'annual', upcoming[8] ?? upcoming[0]!, 3, 'pending', null);
   if (requests.length) {
      for (let i = 0; i < requests.length; i += 500)
         await db.insert(leaveRequest).values(requests.slice(i, i + 500));
   }

   // --- Attendance: the last 90 days up to yesterday (today fills in live as the day goes on).
   const approvedDays = new Map<number, Set<string>>();
   for (const q of requests) {
      if (q.status !== 'approved' || q.halfDay) continue;
      const set = approvedDays.get(q.employeeId!) ?? new Set<string>();
      for (const d of eachDate(q.startDate!, q.endDate!)) set.add(d);
      approvedDays.set(q.employeeId!, set);
   }
   const rows: (typeof attendance.$inferInsert)[] = [];
   const days = workDaysBetween(addDays(today, -90), addDays(today, -1));
   for (const p of people) {
      if (p.status === 'resigned') continue;
      for (const d of days) {
         if (d < p.joiningDate || approvedDays.get(p.id)?.has(d)) continue;
         const plan = plannedDay(p.id, d, rules);
         if (plan) rows.push({ employeeId: p.id, date: d, checkIn: plan.checkIn, checkOut: plan.checkOut });
      }
   }
   // The demo employee forgot to check out on their latest working day (→ a reminder in the bell)
   // and has asked to fix an earlier day (→ waiting in HR's approvals).
   const staffDays = rows.filter((x) => x.employeeId === demoAccounts.staffEmployeeId).map((x) => x.date!);
   const forgot = staffDays.at(-1);
   const toFix = staffDays.at(-4);
   for (const x of rows) {
      if (x.employeeId === demoAccounts.staffEmployeeId && x.date === forgot) x.checkOut = null;
   }
   for (let i = 0; i < rows.length; i += 1000) await db.insert(attendance).values(rows.slice(i, i + 1000));

   const accounts = await db
      .select({
         id: employee.id,
         userId: employee.userId,
         first: employee.firstName,
         last: employee.lastName,
      })
      .from(employee)
      .where(inArray(employee.id, [demoAccounts.hrEmployeeId, demoAccounts.staffEmployeeId]));
   const hr = accounts.find((a) => a.id === demoAccounts.hrEmployeeId);
   const staff = accounts.find((a) => a.id === demoAccounts.staffEmployeeId);
   let corrections = 0;
   if (toFix && staff) {
      const inAt = 9 * 60 + 5;
      const outAt = 18 * 60 + 40;
      await db.insert(attendanceCorrection).values({
         employeeId: staff.id,
         date: toFix,
         checkIn: zonedInstant(toFix, inAt, rules.timezone),
         checkOut: zonedInstant(toFix, outAt, rules.timezone),
         reason: 'Stayed late for the release and the app logged me out before I checked out.',
         createdAt: new Date(`${addDays(toFix, 1)}T04:00:00Z`),
      });
      corrections++;
      if (hr?.userId) {
         const staffName = `${staff.first} ${staff.last}`;
         const pendingLeave = requests.find((q) => q.employeeId === staff.id && q.status === 'pending');
         await db.insert(notification).values([
            {
               userId: hr.userId,
               organizationId: orgId,
               kind: 'correction_requested',
               title: `${staffName} asked to fix their attendance`,
               body: `${dateLabel(toFix)}: ${hhmm(inAt)} – ${hhmm(outAt)}. “Stayed late for the release…”`,
               href: '/attendance?tab=corrections&view=approvals',
               createdAt: new Date(`${addDays(toFix, 1)}T04:00:00Z`),
            },
            ...(pendingLeave
               ? [
                    {
                       userId: hr.userId,
                       organizationId: orgId,
                       kind: 'leave_requested',
                       title: `${staffName} asked for annual leave`,
                       body: `${dateLabel(pendingLeave.startDate!)} – ${dateLabel(pendingLeave.endDate!)} · ${pendingLeave.days} days. “${pendingLeave.reason}”`,
                       href: '/leave?tab=approvals',
                       createdAt: pendingLeave.createdAt as Date,
                    },
                 ]
               : []),
         ]);
      }
      const decided = requests.filter((q) => q.employeeId === staff.id && q.status === 'approved').at(-1);
      if (staff.userId && decided) {
         await db.insert(notification).values({
            userId: staff.userId,
            organizationId: orgId,
            kind: 'leave_decided',
            title: 'Your leave was approved',
            body: `${dateLabel(decided.startDate!)} – ${dateLabel(decided.endDate!)}`,
            href: '/leave',
            readAt: new Date(),
            createdAt: decided.decidedAt ?? new Date(),
         });
      }
   }

   // --- Salaries (BDT/month): 60% basic, 30% house rent, 5% medical, 5% conveyance. People who
   // joined before this year started 12% lower and got a raise on 1 January.
   const salaries: (typeof salaryStructure.$inferInsert)[] = [];
   for (const p of people) {
      if (p.status === 'resigned') continue;
      const title = p.designation.toLowerCase();
      const gross = title.includes('chief')
         ? 450_000
         : /head|manager|lead/.test(title)
           ? r.int(15, 25) * 10_000
           : title.includes('intern')
             ? r.int(15, 20) * 1_000
             : r.int(35, 120) * 1_000;
      if (p.joiningDate < yearStart) {
         const before = Math.round((gross * 0.88) / 1000) * 1000;
         salaries.push({
            employeeId: p.id,
            effectiveFrom: p.joiningDate,
            ...split(before),
            monthlyTax: taxOn(before),
         });
         salaries.push({
            employeeId: p.id,
            effectiveFrom: yearStart,
            ...split(gross),
            monthlyTax: taxOn(gross),
            note: 'Annual increment',
         });
      } else {
         salaries.push({
            employeeId: p.id,
            effectiveFrom: p.joiningDate,
            ...split(gross),
            monthlyTax: taxOn(gross),
         });
      }
   }
   if (salaries.length) await db.insert(salaryStructure).values(salaries);

   // --- Salary loans: the demo employee repays one through payroll from last month; someone has a
   // request waiting for HR; someone else repaid one earlier this year.
   const lastMonth = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
   const grossById = new Map<number, number>();
   for (const sal of salaries) {
      grossById.set(
         sal.employeeId!,
         (sal.basic ?? 0) + (sal.houseRent ?? 0) + (sal.medical ?? 0) + (sal.conveyance ?? 0),
      );
   }
   let loans = 0;
   if (staff) {
      await db.insert(loan).values({
         employeeId: staff.id,
         amount: 60_000,
         interestRate: 5,
         interest: 1_500,
         installments: 6,
         installmentAmount: 10_250,
         reason: 'Deposit for a new flat',
         status: 'active',
         startMonth: lastMonth,
         decidedById: demoAccounts.hrEmployeeId,
         decidedAt: new Date(`${lastMonth}-03T05:00:00Z`),
         decisionNote: 'Approved. Repaid from your salary over six months, 5% a year interest.',
         createdAt: new Date(`${lastMonth}-01T05:00:00Z`),
      });
      loans++;
   }
   const others = people.filter(
      (p) =>
         p.status === 'active' &&
         p.id !== demoAccounts.hrEmployeeId &&
         p.id !== demoAccounts.staffEmployeeId &&
         (grossById.get(p.id) ?? 0) >= 40_000,
   );
   const asker = others[3];
   if (asker) {
      await db.insert(loan).values({
         employeeId: asker.id,
         amount: 40_000,
         interestRate: 5,
         interest: 667,
         installments: 4,
         installmentAmount: 10_167,
         reason: 'Medical treatment for my father',
         createdAt: new Date(now.getTime() - 26 * 3_600_000),
      });
      loans++;
      const [who] = await db
         .select({ first: employee.firstName, last: employee.lastName })
         .from(employee)
         .where(eq(employee.id, asker.id));
      if (hr?.userId && who) {
         await db.insert(notification).values({
            userId: hr.userId,
            organizationId: orgId,
            kind: 'loan_requested',
            title: `${who.first} ${who.last} asked for a salary loan`,
            body: 'BDT 40,000 over 4 months (+ BDT 667 interest at 5% a year). “Medical treatment for my father”',
            href: '/payroll?tab=loans',
            createdAt: new Date(now.getTime() - 26 * 3_600_000),
         });
      }
   }
   const settled = others[7];
   if (settled) {
      const start = `${year}-02`;
      const [row] = await db
         .insert(loan)
         .values({
            employeeId: settled.id,
            amount: 20_000,
            installments: 2,
            installmentAmount: 10_000,
            reason: 'School admission fees',
            status: 'repaid',
            startMonth: start,
            decidedById: demoAccounts.hrEmployeeId,
            decidedAt: new Date(`${year}-01-20T05:00:00Z`),
            repaidAt: new Date(`${year}-03-31T12:00:00Z`),
            createdAt: new Date(`${year}-01-18T05:00:00Z`),
         })
         .returning({ id: loan.id });
      await db.insert(loanRepayment).values([
         {
            loanId: row!.id,
            amount: 10_000,
            source: 'payroll',
            month: start,
            createdAt: new Date(`${year}-02-28T12:00:00Z`),
         },
         {
            loanId: row!.id,
            amount: 10_000,
            source: 'payroll',
            month: `${year}-03`,
            createdAt: new Date(`${year}-03-31T12:00:00Z`),
         },
      ]);
      loans++;
   }

   // --- Salary advances: one waiting for HR, one recovered by last month's payroll.
   const advanceOf = (employeeId: number, percent: number) =>
      Math.floor(((grossById.get(employeeId) ?? 0) * percent) / 100);
   const needy = others[5];
   if (needy) {
      const amount = advanceOf(needy.id, 30);
      await db.insert(loan).values({
         employeeId: needy.id,
         kind: 'advance',
         percent: 30,
         amount,
         installments: 1,
         installmentAmount: amount,
         reason: 'Urgent house repair after the storm',
         createdAt: new Date(now.getTime() - 5 * 3_600_000),
      });
      loans++;
      const [who] = await db
         .select({ first: employee.firstName, last: employee.lastName })
         .from(employee)
         .where(eq(employee.id, needy.id));
      if (hr?.userId && who) {
         await db.insert(notification).values({
            userId: hr.userId,
            organizationId: orgId,
            kind: 'loan_requested',
            title: `${who.first} ${who.last} asked for a salary advance`,
            body: `30% of salary (BDT ${amount.toLocaleString('en-IN')}). “Urgent house repair after the storm”`,
            href: '/payroll?tab=loans',
            createdAt: new Date(now.getTime() - 5 * 3_600_000),
         });
      }
   }
   const early = others[9];
   if (early) {
      const amount = advanceOf(early.id, 25);
      await db.insert(loan).values({
         employeeId: early.id,
         kind: 'advance',
         percent: 25,
         amount,
         installments: 1,
         installmentAmount: amount,
         reason: 'Wedding in the family',
         status: 'active',
         startMonth: lastMonth,
         decidedById: demoAccounts.hrEmployeeId,
         decidedAt: new Date(`${lastMonth}-10T05:00:00Z`),
         createdAt: new Date(`${lastMonth}-09T05:00:00Z`),
      });
      loans++;
   }

   return {
      leaveRequests: requests.length,
      attendance: rows.length,
      holidays: holidayRows.length,
      corrections,
      salaries: salaries.length,
      loans,
   };
}
