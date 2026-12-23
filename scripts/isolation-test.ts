/**
 * Tenant isolation test: creates a second company and checks that its HR (and the demo company's
 * employee, with a forged company cookie) can't read or change the DEMO company's data through
 * any API procedure. Also fails if an access check is called without `await`.
 *
 *   bun run test:isolation        (local database; run `bun run db:fresh` first)
 */
import { execSync } from 'node:child_process';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { createCaller } from '@/server/api/root';
import { closeDb, db, rawDb, withOrgScope } from '@/server/db';
import * as s from '@/server/db/schema';

let passed = 0;
const failures: string[] = [];
const ok = (name: string, condition: boolean, detail = '') => {
   if (condition) passed++;
   else failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
};
/** The call must be refused (any tRPC error). */
async function refused(name: string, call: () => Promise<unknown>) {
   try {
      const result = await call();
      failures.push(`${name} — expected an error, got ${JSON.stringify(result)?.slice(0, 160)}`);
   } catch (err) {
      const code = (err as { code?: string }).code;
      if (code && ['NOT_FOUND', 'FORBIDDEN', 'BAD_REQUEST', 'CONFLICT'].includes(code)) passed++;
      else failures.push(`${name} — unexpected error ${code ?? ''} ${(err as Error).message}`);
   }
}

type U = typeof s.user.$inferSelect;
const callerFor = (user: U, orgCookie?: number) =>
   createCaller({
      db,
      session: { user, session: {} } as never,
      headers: new Headers(orgCookie ? { cookie: `hris_org=${orgCookie}` } : {}),
   });
const userBy = async (username: string) =>
   (await db.select().from(s.user).where(eq(s.user.username, username)).limit(1))[0]!;

async function main() {
   // ---------------------------------------------------------------- 0. no unawaited access checks
   const unawaited = execSync(
      String.raw`grep -rnE "assert(CanAccess|SameOrg|CanSeeWork|CanApprove)\(" src | grep -vE "await |export async function|return assertSameOrg" || true`,
   )
      .toString()
      .trim();
   ok('every access check is awaited', unawaited === '', unawaited);

   // ---------------------------------------------------------------- 1. company A = the demo company
   const [demo] = await db.select().from(s.organization).where(eq(s.organization.isDemo, true));
   if (!demo) throw new Error('No demo company: run `bun run db:fresh` first.');
   const A = demo.id;
   const hrA = await userBy('admin');
   const empA = await userBy('employee');
   const asHrA = callerFor(hrA, A);
   await asHrA.payroll.runs(); // makes sure the demo payroll exists (payslips to probe)

   const aEmployees = await db
      .select({ id: s.employee.id })
      .from(s.employee)
      .where(eq(s.employee.organizationId, A));
   const aIds = new Set(aEmployees.map((e) => e.id));
   const aStaff = aEmployees.at(-1)!.id;
   const [aLeave] = await db
      .select({ id: s.leaveRequest.id, status: s.leaveRequest.status })
      .from(s.leaveRequest)
      .where(and(inArray(s.leaveRequest.employeeId, [...aIds]), eq(s.leaveRequest.status, 'pending')))
      .limit(1);
   const [aCorrection] = await db
      .select({ id: s.attendanceCorrection.id })
      .from(s.attendanceCorrection)
      .where(inArray(s.attendanceCorrection.employeeId, [...aIds]))
      .limit(1);
   const [aLoan] = await db
      .select({ id: s.loan.id, status: s.loan.status })
      .from(s.loan)
      .where(and(inArray(s.loan.employeeId, [...aIds]), eq(s.loan.status, 'pending')))
      .limit(1);
   const [aActiveLoan] = await db
      .select({ id: s.loan.id })
      .from(s.loan)
      .where(and(inArray(s.loan.employeeId, [...aIds]), eq(s.loan.status, 'active')))
      .limit(1);
   const [aType] = await db.select().from(s.leaveType).where(eq(s.leaveType.organizationId, A)).limit(1);
   const [aHoliday] = await db.select().from(s.holiday).where(eq(s.holiday.organizationId, A)).limit(1);
   const [aSlip] = await db
      .select({ id: s.payslip.id })
      .from(s.payslip)
      .innerJoin(s.payrollRun, eq(s.payrollRun.id, s.payslip.runId))
      .where(eq(s.payrollRun.organizationId, A))
      .limit(1);
   const [aSalary] = await db
      .select({ id: s.salaryStructure.id })
      .from(s.salaryStructure)
      .where(inArray(s.salaryStructure.employeeId, [...aIds]))
      .limit(1);
   const [aContact] = await db
      .select({ id: s.contact.id })
      .from(s.contact)
      .where(inArray(s.contact.employeeId, [...aIds]))
      .limit(1);
   for (const [what, v] of Object.entries({
      aLeave,
      aCorrection,
      aLoan,
      aActiveLoan,
      aType,
      aHoliday,
      aSlip,
      aSalary,
      aContact,
   })) {
      if (!v) throw new Error(`Demo data is missing ${what}; reseed with \`bun run db:fresh\`.`);
   }

   // ---------------------------------------------------------------- 2. company B, made by the platform admin
   const superAdmin = await userBy(process.env.SUPERADMIN_USERNAME ?? 'superadmin');
   const tag = Date.now().toString(36);
   const created = await callerFor(superAdmin).platform.createCompany({
      name: `Isolation Test ${tag}`,
      hr: {
         firstName: 'Iso',
         lastName: 'Tester',
         email: `iso-${tag}@example.com`,
         username: `iso-${tag}`,
         designation: 'HR Manager',
      },
   });
   const B = created.orgId;
   const hrB = await userBy(`iso-${tag}`);
   const asHrB = callerFor(hrB, B);

   try {
      // ------------------------------------------------------------ 3. reads: B's lists never include A
      const directory = await asHrB.employee.directory({
         page: 1,
         pageSize: 96,
         sort: 'name',
         sortDir: 'asc',
      } as never);
      const dirRows = (directory as { rows: { id: number }[] }).rows;
      ok(
         'directory shows only company B',
         dirRows.length === 1 && !dirRows.some((r) => aIds.has(r.id)),
         `${dirRows.length} rows`,
      );
      const people = (await asHrB.employee.people()) as { id: number }[];
      ok('people list shows only company B', !people.some((p) => aIds.has(p.id)));
      const chart = await asHrB.employee.orgChart();
      ok('org chart shows only company B', !chart.some((p) => aIds.has(p.id)));
      const hrOverview = await asHrB.employee.hrOverview();
      ok('HR overview counts only company B', hrOverview.active <= 1, `active=${hrOverview.active}`);
      const daily = await asHrB.attendance.daily({ date: new Date().toISOString().slice(0, 10) });
      ok("who's-in shows only company B", !daily.rows.some((r) => aIds.has(r.id)));
      const leaveAll = await asHrB.leave.list({ scope: 'all', page: 1, pageSize: 100 });
      ok('company leave list is empty for B', leaveAll.total === 0, `total=${leaveAll.total}`);
      const leaveApprovals = await asHrB.leave.list({ scope: 'approvals', page: 1, pageSize: 100 });
      ok('leave approvals are empty for B', leaveApprovals.total === 0, `total=${leaveApprovals.total}`);
      ok('pending leave count is 0 for B', (await asHrB.leave.pendingCount()) === 0);
      const calendar = await asHrB.leave.calendar({ month: new Date().toISOString().slice(0, 7) });
      ok('team calendar shows only company B', !calendar.entries.some((e) => aIds.has(e.employeeId)));
      const corrections = await asHrB.correction.list({ scope: 'all' });
      ok('corrections list is empty for B', corrections.total === 0);
      ok('pending corrections count is 0 for B', (await asHrB.correction.pendingCount()) === 0);
      const types = await asHrB.settings.leaveTypes();
      ok("B's leave types are B's own", !types.some((t) => t.id === aType!.id) && types.length > 0);
      const holidays = await asHrB.settings.holidays({ year: Number(aHoliday!.date.slice(0, 4)) });
      ok("B's holidays are B's own", !holidays.some((h) => h.id === aHoliday!.id));
      const report = await asHrB.report.monthly({ month: new Date().toISOString().slice(0, 7) });
      ok('monthly report covers only company B', !report.employees.some((e) => aIds.has(e.id)));
      const salaries = await asHrB.payroll.salaries();
      ok('salary list shows only company B', !salaries.some((e) => aIds.has(e.id)));
      const runs = await asHrB.payroll.runs();
      ok('B has no payroll runs (A has some)', runs.length === 0, `${runs.length} runs`);
      const loans = await asHrB.loan.list({});
      ok('loan list is empty for B', loans.loans.length === 0);
      ok('pending loan count is 0 for B', (await asHrB.loan.pendingCount()) === 0);
      const notes = await asHrB.notification.list();
      ok(
         "B's HR sees no A notifications",
         notes.items.every((n) => n.organizationId === B),
      );

      // ------------------------------------------------------------ 4. by-id reads of A's rows are refused
      await refused('profile of an A employee', () => asHrB.employee.profile({ id: aStaff }));
      await refused('records of an A employee', () =>
         asHrB.records.list({ section: 'contacts', employeeId: aStaff }),
      );
      await refused('attendance month of an A employee', () =>
         asHrB.attendance.month({ employeeId: aStaff, month: new Date().toISOString().slice(0, 7) }),
      );
      await refused('leave balances of an A employee', () => asHrB.leave.balances({ employeeId: aStaff }));
      await refused('leave overlaps of an A employee', () =>
         asHrB.leave.overlaps({ employeeId: aStaff, from: '2026-01-01', to: '2026-12-31' }),
      );
      await refused('salary history of an A employee', () =>
         asHrB.payroll.salaryHistory({ employeeId: aStaff }),
      );
      await refused('repayments of an A loan', () => asHrB.loan.repayments({ loanId: aLoan!.id }));

      // ------------------------------------------------------------ 5. writes to A's rows are refused (and change nothing)
      await refused('edit an A employee', () =>
         asHrB.employee.updateGroup({ id: aStaff, group: 'general', data: { firstName: 'Hacked' } } as never),
      );
      await refused('re-manage an A employee', () =>
         asHrB.employee.setManager({ id: aStaff, managerId: null }),
      );
      await refused('delete an A contact record', () =>
         asHrB.records.remove({ section: 'contacts', id: aContact!.id }),
      );
      await refused('decide an A leave request', () =>
         asHrB.leave.decide({ id: aLeave!.id, decision: 'approved' }),
      );
      await refused('decide an A correction', () =>
         asHrB.correction.decide({ id: aCorrection!.id, decision: 'approved' }),
      );
      await refused('edit an A leave type', () =>
         asHrB.settings.updateLeaveType({ id: aType!.id, name: 'Hacked', yearlyAllowance: 0, active: false }),
      );
      await refused('remove an A holiday', () => asHrB.settings.removeHoliday({ id: aHoliday!.id }));
      await refused('rename an A holiday', () =>
         asHrB.settings.saveHoliday({ id: aHoliday!.id, date: aHoliday!.date, name: 'Hacked' }),
      );
      await refused('give an A employee a salary', () =>
         asHrB.payroll.saveSalary({
            employeeId: aStaff,
            effectiveFrom: '2030-01-01',
            basic: 1,
            houseRent: 0,
            medical: 0,
            conveyance: 0,
            otherAllowance: 0,
            monthlyTax: 0,
         }),
      );
      await refused('delete an A salary', () => asHrB.payroll.removeSalary({ id: aSalary!.id }));
      await refused('adjust an A payslip', () =>
         asHrB.payroll.adjust({ slipId: aSlip!.id, bonus: 100, otherDeduction: 0, note: 'x' }),
      );
      await refused('approve an A loan', () => asHrB.loan.decide({ id: aLoan!.id, decision: 'approved' }));
      await refused('repay an A loan', () =>
         asHrB.loan.recordRepayment({ loanId: aActiveLoan!.id, amount: 1, note: 'cash' }),
      );
      await refused('reschedule an A loan', () =>
         asHrB.loan.reschedule({ loanId: aActiveLoan!.id, remainingInstallments: 1, note: 'test it' }),
      );

      const [leaveAfter] = await db.select().from(s.leaveRequest).where(eq(s.leaveRequest.id, aLeave!.id));
      ok('A leave request unchanged', leaveAfter?.status === aLeave!.status);
      const [typeAfter] = await db.select().from(s.leaveType).where(eq(s.leaveType.id, aType!.id));
      ok('A leave type unchanged', typeAfter?.name === aType!.name);
      const [holidayAfter] = await db.select().from(s.holiday).where(eq(s.holiday.id, aHoliday!.id));
      ok('A holiday unchanged', holidayAfter?.name === aHoliday!.name);
      const [staffAfter] = await db.select().from(s.employee).where(eq(s.employee.id, aStaff));
      ok('A employee unchanged', staffAfter?.firstName !== 'Hacked');

      // ------------------------------------------------------------ 6. forged company cookies don't switch companies
      const forgedB = callerFor(hrB, A); // B's HR claims to be in A
      const forgedDir = (await forgedB.employee.directory({
         page: 1,
         pageSize: 96,
         sort: 'name',
         sortDir: 'asc',
      } as never)) as {
         rows: { id: number }[];
      };
      ok("B's HR with A's cookie still sees only B", !forgedDir.rows.some((r) => aIds.has(r.id)));
      const forgedA = callerFor(empA, B); // A's employee claims to be in B
      const me = await forgedA.employee.me();
      ok("A's employee with B's cookie stays in A", aIds.has(me.employeeId ?? -1));
      await refused("A's employee can't use HR tools in B", () => forgedA.payroll.salaries());

      // ------------------------------------------------------------ 7. the platform admin isn't inside any company
      await refused('platform admin has no company data access', () =>
         callerFor(superAdmin).employee.people(),
      );
      await refused('HR can’t use platform tools', () => asHrA.platform.companies());

      // ------------------------------------------------------------ 8. row-level security on its own
      // Raw, UNFILTERED queries inside company B's scope: only Postgres policies stand in the way.
      await withOrgScope(B, async () => {
         const all = await db.select({ id: s.employee.id, org: s.employee.organizationId }).from(s.employee);
         ok(
            'RLS: unfiltered employee query sees only company B',
            all.length > 0 && all.every((e) => e.org === B),
            `${all.length} rows`,
         );
         const leave = await db.select().from(s.leaveRequest).where(eq(s.leaveRequest.id, aLeave!.id));
         ok("RLS: A's leave request is invisible by id", leave.length === 0);
         const contact = await db.select().from(s.contact).where(eq(s.contact.id, aContact!.id));
         ok("RLS: A's contact record is invisible by id", contact.length === 0);
         const slip = await db.select().from(s.payslip).where(eq(s.payslip.id, aSlip!.id));
         ok("RLS: A's payslip is invisible by id", slip.length === 0);
         const repayments = await db.select().from(s.loanRepayment);
         ok('RLS: no loan repayments from A', repayments.length === 0, `${repayments.length} rows`);
         const scopedTypes = await db.select({ org: s.leaveType.organizationId }).from(s.leaveType);
         ok("RLS: leave types are B's only", scopedTypes.length > 0 && scopedTypes.every((t) => t.org === B));
         const orgs = await db.select({ id: s.organization.id }).from(s.organization);
         ok('RLS: only company B is visible', orgs.length === 1 && orgs[0]!.id === B);
         const updated = await db
            .update(s.leaveType)
            .set({ name: 'Hacked' })
            .where(eq(s.leaveType.id, aType!.id))
            .returning({ id: s.leaveType.id });
         ok("RLS: updating A's leave type touches nothing", updated.length === 0);
      });
      const refusedSql = async (name: string, run: () => Promise<unknown>) => {
         try {
            await withOrgScope(B, run);
            failures.push(`${name} — expected the database to refuse`);
         } catch {
            passed++;
         }
      };
      await refusedSql('RLS: inserting a holiday into company A', () =>
         db.insert(s.holiday).values({ organizationId: A, date: '2031-01-01', name: 'Hacked' }),
      );
      await refusedSql('RLS: inserting attendance for an A employee', () =>
         db.insert(s.attendance).values({ employeeId: aStaff, date: '2031-01-02', checkIn: new Date() }),
      );
      await refusedSql('RLS: moving a B employee into company A', () =>
         db.update(s.employee).set({ organizationId: A }).where(eq(s.employee.organizationId, B)),
      );
      // The restricted role with no company set fails closed (no rows, an error).
      try {
         await rawDb().transaction(async (tx) => {
            await tx.execute(sql.raw('set local role hris_app'));
            await tx.select().from(s.employee);
         });
         failures.push('RLS: restricted role without a company should error');
      } catch {
         passed++;
      }
      const [typeStill] = await db.select().from(s.leaveType).where(eq(s.leaveType.id, aType!.id));
      ok("RLS: A's leave type still unchanged", typeStill?.name === aType!.name);
   } finally {
      // Clean up company B and its HR account.
      await db.delete(s.organization).where(eq(s.organization.id, B));
      await db.delete(s.user).where(eq(s.user.id, hrB.id));
   }

   console.log(`\n${passed} passed, ${failures.length} failed`);
   for (const f of failures) console.log(`  ✗ ${f}`);
   return failures.length === 0;
}

main()
   .then(async (good) => {
      await closeDb();
      process.exit(good ? 0 : 1);
   })
   .catch(async (err: unknown) => {
      console.error('❌ Isolation test crashed:', err);
      await closeDb();
      process.exit(1);
   });
