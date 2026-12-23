import {
   boolean,
   date,
   index,
   integer,
   jsonb,
   pgEnum,
   pgTable,
   real,
   serial,
   smallint,
   text,
   timestamp,
   uniqueIndex,
   type AnyPgColumn,
} from 'drizzle-orm/pg-core';
// Relative import (not `@/`): drizzle-kit loads this file outside the Next.js alias setup.
import {
   ACTIVITY_CATEGORIES,
   BLOOD_GROUPS,
   CONTACT_TYPES,
   COUNTRIES,
   DEGREES,
   DEPARTMENTS,
   DEPENDENT_RELATIONS,
   DIVISIONS,
   DOCUMENT_TYPES,
   EMPLOYEE_STATUSES,
   EMPLOYMENT_TYPES,
   GENDERS,
   LEAVE_STATUSES,
   MARITAL_STATUSES,
   NOMINEE_RELATIONS,
   RELIGIONS,
   RESULTS,
   values,
   WORK_LOCATIONS,
} from '../../../lib/options';
import { user } from './auth';

/*
 * One employee row holds the person's single-value profile (general, family and job details).
 * Everything an employee can have several of lives in its own table, keyed by employee_id.
 * Files (photo, attachments, documents) are stored in Vercel Blob / local disk; rows keep the key.
 */

export const genderEnum = pgEnum('gender', values(GENDERS));
export const religionEnum = pgEnum('religion', values(RELIGIONS));
export const bloodGroupEnum = pgEnum('blood_group', values(BLOOD_GROUPS));
export const maritalStatusEnum = pgEnum('marital_status', values(MARITAL_STATUSES));
export const employmentTypeEnum = pgEnum('employment_type', values(EMPLOYMENT_TYPES));
export const employeeStatusEnum = pgEnum('employee_status', values(EMPLOYEE_STATUSES));
export const departmentEnum = pgEnum('department', values(DEPARTMENTS));
export const workLocationEnum = pgEnum('work_location', values(WORK_LOCATIONS));
export const divisionEnum = pgEnum('division', values(DIVISIONS));
export const countryEnum = pgEnum('country', values(COUNTRIES));
export const contactTypeEnum = pgEnum('contact_type', values(CONTACT_TYPES));
export const degreeEnum = pgEnum('degree', values(DEGREES));
export const resultEnum = pgEnum('result', values(RESULTS));
export const activityCategoryEnum = pgEnum('activity_category', values(ACTIVITY_CATEGORIES));
export const dependentRelationEnum = pgEnum('dependent_relation', values(DEPENDENT_RELATIONS));
export const nomineeRelationEnum = pgEnum('nominee_relation', values(NOMINEE_RELATIONS));
export const documentTypeEnum = pgEnum('document_type', values(DOCUMENT_TYPES));
export const addressKindEnum = pgEnum('address_kind', ['present', 'permanent']);

const timestamps = {
   createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
   updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
};

// ---------------------------------------------------------------------------------------------
// Tenancy: every company is an organization; people belong to it through `member`.
// ---------------------------------------------------------------------------------------------

/** A company using the HRIS. Everything company-level hangs off it (directly or via employee). */
export const organization = pgTable(
   'organization',
   {
      id: serial().primaryKey(),
      name: text().notNull(),
      /** URL-safe unique handle, e.g. "acme". */
      slug: text().notNull(),
      /** The public demo company: the only one the nightly reset touches. */
      isDemo: boolean().notNull().default(false),
      ...timestamps,
   },
   (t) => [uniqueIndex('organization_slug_idx').on(t.slug)],
);

export const memberRoleEnum = pgEnum('member_role', ['hr', 'employee']);

/** A sign-in account's role in one company (HR or employee). One account can be in several. */
export const member = pgTable(
   'member',
   {
      id: serial().primaryKey(),
      organizationId: integer()
         .notNull()
         .references(() => organization.id, { onDelete: 'cascade' }),
      userId: text()
         .notNull()
         .references(() => user.id, { onDelete: 'cascade' }),
      role: memberRoleEnum().notNull().default('employee'),
      ...timestamps,
   },
   (t) => [
      uniqueIndex('member_org_user_idx').on(t.organizationId, t.userId),
      index('member_user_idx').on(t.userId),
   ],
);

/** The owning company of a row. */
const companyId = () =>
   integer()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' });

export const employee = pgTable(
   'employee',
   {
      id: serial().primaryKey(),
      organizationId: companyId(),
      /** Sign-in account, if the employee has one. */
      userId: text().references(() => user.id, { onDelete: 'set null' }),
      employeeCode: text().notNull(),
      firstName: text().notNull(),
      lastName: text().notNull(),
      photoKey: text(),
      status: employeeStatusEnum().notNull().default('active'),

      // Job (editable by HR only)
      designation: text().notNull(),
      department: departmentEnum().notNull(),
      section: text(),
      workLocation: workLocationEnum().notNull(),
      employmentType: employmentTypeEnum().notNull().default('full_time'),
      joiningDate: date({ mode: 'string' }).notNull(),
      idCardNumber: text(),
      managerId: integer().references((): AnyPgColumn => employee.id, { onDelete: 'set null' }),

      // Contact shown in the profile header
      officialEmail: text().notNull(),
      phone: text(),
      linkedinUrl: text(),
      facebookUrl: text(),
      websiteUrl: text(),

      // General / biographical
      dateOfBirth: date({ mode: 'string' }),
      gender: genderEnum(),
      religion: religionEnum(),
      bloodGroup: bloodGroupEnum(),
      identificationMark: text(),
      nid: text(),
      tin: text(),
      passportNumber: text(),
      drivingLicenseNumber: text(),

      // Family
      fathersName: text(),
      mothersName: text(),
      maritalStatus: maritalStatusEnum(),
      spouseName: text(),

      ...timestamps,
   },
   (t) => [
      uniqueIndex('employee_code_idx').on(t.organizationId, t.employeeCode),
      index('employee_org_idx').on(t.organizationId),
      uniqueIndex('employee_user_idx').on(t.organizationId, t.userId),
      index('employee_department_idx').on(t.department),
      index('employee_manager_idx').on(t.managerId),
   ],
);

const owner = () =>
   integer()
      .notNull()
      .references(() => employee.id, { onDelete: 'cascade' });

/** Present and permanent address (at most one of each per employee). */
export const employeeAddress = pgTable(
   'employee_address',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      kind: addressKindEnum().notNull(),
      address: text().notNull(),
      division: divisionEnum(),
      district: text(),
      postalCode: text(),
      country: countryEnum().notNull().default('bangladesh'),
      contactPersonName: text(),
      contactNumber: text(),
      email: text(),
      ...timestamps,
   },
   (t) => [uniqueIndex('employee_address_kind_idx').on(t.employeeId, t.kind)],
);

export const contact = pgTable(
   'contact',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      type: contactTypeEnum().notNull(),
      number: text().notNull(),
      email: text(),
      ...timestamps,
   },
   (t) => [index('contact_employee_idx').on(t.employeeId)],
);

export const emergencyContact = pgTable(
   'emergency_contact',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      name: text().notNull(),
      relation: text().notNull(),
      number: text().notNull(),
      email: text(),
      ...timestamps,
   },
   (t) => [index('emergency_contact_employee_idx').on(t.employeeId)],
);

export const reference = pgTable(
   'reference',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      name: text().notNull(),
      organization: text().notNull(),
      designation: text(),
      number: text(),
      email: text(),
      nid: text(),
      ...timestamps,
   },
   (t) => [index('reference_employee_idx').on(t.employeeId)],
);

export const academicQualification = pgTable(
   'academic_qualification',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      degree: degreeEnum().notNull(),
      institution: text().notNull(),
      boardOrUniversity: text().notNull(),
      major: text(),
      result: resultEnum().notNull(),
      cgpa: real(),
      passingYear: smallint().notNull(),
      durationYears: smallint(),
      attachmentKey: text(),
      ...timestamps,
   },
   (t) => [index('academic_employee_idx').on(t.employeeId)],
);

export const employmentHistory = pgTable(
   'employment_history',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      organization: text().notNull(),
      organizationAddress: text().notNull(),
      designation: text().notNull(),
      startDate: date({ mode: 'string' }).notNull(),
      endDate: date({ mode: 'string' }),
      description: text(),
      lastGrossSalary: integer(),
      attachmentKey: text(),
      ...timestamps,
   },
   (t) => [index('employment_employee_idx').on(t.employeeId)],
);

export const training = pgTable(
   'training',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      title: text().notNull(),
      durationHours: smallint().notNull(),
      content: text().notNull(),
      fee: integer(),
      institution: text(),
      institutionAddress: text(),
      certificateAchieved: boolean().notNull().default(false),
      fundedBy: text(),
      startDate: date({ mode: 'string' }),
      endDate: date({ mode: 'string' }),
      attachmentKey: text(),
      ...timestamps,
   },
   (t) => [index('training_employee_idx').on(t.employeeId)],
);

export const extracurricular = pgTable(
   'extracurricular',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      category: activityCategoryEnum().notNull(),
      activity: text().notNull(),
      details: text(),
      ...timestamps,
   },
   (t) => [index('extracurricular_employee_idx').on(t.employeeId)],
);

export const dependent = pgTable(
   'dependent',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      name: text().notNull(),
      dateOfBirth: date({ mode: 'string' }),
      gender: genderEnum().notNull(),
      relation: dependentRelationEnum().notNull(),
      ...timestamps,
   },
   (t) => [index('dependent_employee_idx').on(t.employeeId)],
);

export const nominee = pgTable(
   'nominee',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      name: text().notNull(),
      relation: nomineeRelationEnum().notNull(),
      /** Share of benefits in percent; an employee's nominees add up to 100 at most. */
      proportion: smallint().notNull(),
      address: text(),
      phone: text(),
      nidOrBirthCertificate: text(),
      photoKey: text(),
      ...timestamps,
   },
   (t) => [index('nominee_employee_idx').on(t.employeeId)],
);

export const document = pgTable(
   'document',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      type: documentTypeEnum().notNull(),
      title: text().notNull(),
      fileKey: text().notNull(),
      fileName: text().notNull(),
      mimeType: text().notNull(),
      size: integer().notNull(),
      ...timestamps,
   },
   (t) => [index('document_employee_idx').on(t.employeeId)],
);

// ---------------------------------------------------------------------------------------------
// Attendance, leave and holidays
// ---------------------------------------------------------------------------------------------

export const leaveStatusEnum = pgEnum('leave_status', values(LEAVE_STATUSES));

/** Company rules HR can change (single row, id = 1). Times are local to `timezone`. */
export const orgSetting = pgTable('org_setting', {
   /** One row per company. */
   organizationId: integer()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'cascade' }),
   /** Working days, 0 = Sunday … 6 = Saturday. */
   workDays: smallint().array().notNull(),
   /** Office hours, "HH:MM". */
   officeStart: text().notNull(),
   officeEnd: text().notNull(),
   /** Minutes after officeStart before a check-in counts as late. */
   graceMinutes: smallint().notNull(),
   /** Hours worked that make a full day. */
   fullDayHours: real().notNull(),
   timezone: text().notNull().default('Asia/Dhaka'),
   // Payroll rules
   /** Every N late arrivals cost one day's pay; 0 = lates are never deducted. */
   payrollLatesPerDay: smallint().notNull().default(0),
   /** Deduct a day's pay for each unauthorised absence. */
   payrollDeductAbsence: boolean().notNull().default(true),
   /** Employee provident fund contribution, % of basic; 0 = no provident fund. */
   payrollPfPercent: real().notNull().default(0),
   /** One day's pay = gross ÷ calendar days in the month, or ÷ the month's working days. */
   payrollDayBasis: text().$type<'calendar' | 'working'>().notNull().default('calendar'),
   /** Largest salary loan, as a multiple of monthly gross; 0 = loans are turned off. */
   loanMaxMultiple: real().notNull().default(3),
   /** Most monthly instalments a loan can be repaid in. */
   loanMaxInstallments: smallint().notNull().default(12),
   /** Largest salary advance, % of monthly gross; 0 = advances are turned off. */
   advanceMaxPercent: smallint().notNull().default(50),
   /** Yearly interest on salary loans, %, charged flat on the principal; 0 = interest-free. */
   loanInterestPercent: real().notNull().default(0),
   ...timestamps,
});

export const leaveType = pgTable(
   'leave_type',
   {
      id: serial().primaryKey(),
      organizationId: companyId(),
      code: text().notNull(),
      name: text().notNull(),
      /** Days per calendar year; null = no limit (e.g. unpaid). */
      yearlyAllowance: smallint(),
      /** Only employees of this gender can take it (maternity / paternity). */
      onlyFor: genderEnum(),
      paid: boolean().notNull().default(true),
      /** Display colour (CSS colour). */
      color: text().notNull(),
      active: boolean().notNull().default(true),
      sortOrder: smallint().notNull().default(0),
      ...timestamps,
   },
   (t) => [uniqueIndex('leave_type_code_idx').on(t.organizationId, t.code)],
);

export const holiday = pgTable(
   'holiday',
   {
      id: serial().primaryKey(),
      organizationId: companyId(),
      date: date({ mode: 'string' }).notNull(),
      name: text().notNull(),
      ...timestamps,
   },
   (t) => [uniqueIndex('holiday_date_idx').on(t.organizationId, t.date)],
);

/** One row per employee per local working date. */
export const attendance = pgTable(
   'attendance',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      /** Local date of the check-in. */
      date: date({ mode: 'string' }).notNull(),
      checkIn: timestamp({ withTimezone: true }).notNull(),
      checkOut: timestamp({ withTimezone: true }),
      ...timestamps,
   },
   (t) => [
      uniqueIndex('attendance_employee_date_idx').on(t.employeeId, t.date),
      index('attendance_date_idx').on(t.date),
   ],
);

export const leaveRequest = pgTable(
   'leave_request',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      leaveTypeId: integer()
         .notNull()
         .references(() => leaveType.id),
      startDate: date({ mode: 'string' }).notNull(),
      endDate: date({ mode: 'string' }).notNull(),
      /** A single half day (start = end). */
      halfDay: boolean().notNull().default(false),
      /** Working days the request covers (weekends and holidays excluded). */
      days: real().notNull(),
      reason: text().notNull(),
      status: leaveStatusEnum().notNull().default('pending'),
      decidedById: integer().references(() => employee.id, { onDelete: 'set null' }),
      decidedAt: timestamp({ withTimezone: true }),
      decisionNote: text(),
      ...timestamps,
   },
   (t) => [
      index('leave_employee_status_idx').on(t.employeeId, t.status),
      index('leave_dates_idx').on(t.startDate, t.endDate),
      index('leave_status_idx').on(t.status),
   ],
);

/**
 * A fix to one day's attendance (forgot to check in or out), approved like leave: by the
 * employee's manager or HR. Approving writes the times into `attendance`.
 */
export const attendanceCorrection = pgTable(
   'attendance_correction',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      date: date({ mode: 'string' }).notNull(),
      checkIn: timestamp({ withTimezone: true }).notNull(),
      checkOut: timestamp({ withTimezone: true }).notNull(),
      reason: text().notNull(),
      status: leaveStatusEnum().notNull().default('pending'),
      decidedById: integer().references(() => employee.id, { onDelete: 'set null' }),
      decidedAt: timestamp({ withTimezone: true }),
      decisionNote: text(),
      ...timestamps,
   },
   (t) => [
      index('correction_employee_status_idx').on(t.employeeId, t.status),
      index('correction_status_idx').on(t.status),
   ],
);

// ---------------------------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------------------------

/** An in-app notice for one user (the bell). Sent by email too when the user opted in. */
export const notification = pgTable(
   'notification',
   {
      id: serial().primaryKey(),
      organizationId: companyId(),
      userId: text()
         .notNull()
         .references(() => user.id, { onDelete: 'cascade' }),
      /** leave_requested · leave_decided · correction_requested · correction_decided · missed_checkout */
      kind: text().notNull(),
      title: text().notNull(),
      body: text(),
      /** Where clicking it goes (an in-app path). */
      href: text(),
      /** Set for notices that must be sent once only (e.g. one reminder per missed check-out). */
      dedupeKey: text(),
      readAt: timestamp({ withTimezone: true }),
      createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
   },
   (t) => [
      index('notification_user_created_idx').on(t.userId, t.createdAt),
      uniqueIndex('notification_user_dedupe_idx').on(t.userId, t.organizationId, t.dedupeKey),
   ],
);

/** Per-user settings that aren't part of the employee profile. */
export const userPreference = pgTable('user_preference', {
   userId: text()
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
   emailNotifications: boolean().notNull().default(false),
   ...timestamps,
});

// ---------------------------------------------------------------------------------------------
// Payroll
// ---------------------------------------------------------------------------------------------

/** Monthly salary in BDT, by component. A new row from `effectiveFrom` keeps the history. */
export const salaryStructure = pgTable(
   'salary_structure',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      effectiveFrom: date({ mode: 'string' }).notNull(),
      basic: integer().notNull(),
      houseRent: integer().notNull().default(0),
      medical: integer().notNull().default(0),
      conveyance: integer().notNull().default(0),
      otherAllowance: integer().notNull().default(0),
      /** Income tax withheld every month (TDS), a fixed amount. */
      monthlyTax: integer().notNull().default(0),
      note: text(),
      ...timestamps,
   },
   (t) => [uniqueIndex('salary_employee_from_idx').on(t.employeeId, t.effectiveFrom)],
);

export const payrollStatusEnum = pgEnum('payroll_status', ['draft', 'finalized']);

/** One payroll per month: a draft HR can recalculate and adjust, then finalized (locked). */
export const payrollRun = pgTable(
   'payroll_run',
   {
      id: serial().primaryKey(),
      organizationId: companyId(),
      /** "YYYY-MM" */
      month: text().notNull(),
      status: payrollStatusEnum().notNull().default('draft'),
      finalizedAt: timestamp({ withTimezone: true }),
      finalizedById: integer().references(() => employee.id, { onDelete: 'set null' }),
      ...timestamps,
   },
   (t) => [uniqueIndex('payroll_run_month_idx').on(t.organizationId, t.month)],
);

export type PayLine = {
   label: string;
   amount: number;
   detail?: string;
   /** Set on a "Loan repayment" deduction: finalizing records it against this loan. */
   loanId?: number;
};

/**
 * One employee's pay for a run. Names, days and amounts are copied in when it's calculated, so a
 * finalized payslip never changes even if the salary or the employee record does later.
 */
export const payslip = pgTable(
   'payslip',
   {
      id: serial().primaryKey(),
      runId: integer()
         .notNull()
         .references(() => payrollRun.id, { onDelete: 'cascade' }),
      employeeId: owner(),
      employeeCode: text().notNull(),
      name: text().notNull(),
      designation: text().notNull(),
      department: departmentEnum().notNull(),
      /** Calendar days in the month, and the days the person was employed in it. */
      calendarDays: smallint().notNull(),
      employedDays: smallint().notNull(),
      workingDays: smallint().notNull(),
      presentDays: smallint().notNull(),
      unpaidLeaveDays: real().notNull(),
      absentDays: smallint().notNull(),
      lateCount: smallint().notNull(),
      /** Pay for one day (BDT, rounded) used for the day-based deductions. */
      dayRate: integer().notNull(),
      earnings: jsonb().$type<PayLine[]>().notNull(),
      deductions: jsonb().$type<PayLine[]>().notNull(),
      /** HR's manual adjustments on the draft. */
      bonus: integer().notNull().default(0),
      otherDeduction: integer().notNull().default(0),
      adjustmentNote: text(),
      gross: integer().notNull(),
      totalDeductions: integer().notNull(),
      net: integer().notNull(),
      ...timestamps,
   },
   (t) => [
      uniqueIndex('payslip_run_employee_idx').on(t.runId, t.employeeId),
      index('payslip_employee_idx').on(t.employeeId),
   ],
);

export const loanStatusEnum = pgEnum('loan_status', ['pending', 'active', 'rejected', 'cancelled', 'repaid']);

/**
 * A salary loan: requested by the employee, approved by HR, repaid in monthly instalments taken
 * from payroll (plus any manual repayments HR records).
 */
export const loan = pgTable(
   'loan',
   {
      id: serial().primaryKey(),
      employeeId: owner(),
      /** A loan repaid over months, or an advance on one month's salary (recovered in one go). */
      kind: text().$type<'loan' | 'advance'>().notNull().default('loan'),
      /** Advances: the share of monthly gross asked for. */
      percent: smallint(),
      /** Principal, BDT. */
      amount: integer().notNull(),
      /** Yearly rate (%) agreed when it was requested, and the flat interest it adds (BDT). */
      interestRate: real().notNull().default(0),
      interest: integer().notNull().default(0),
      /** Total instalments, including ones already paid (changes when HR changes the plan). */
      installments: smallint().notNull(),
      /** Deducted each month; the last instalment takes whatever is left. */
      installmentAmount: integer().notNull(),
      reason: text().notNull(),
      status: loanStatusEnum().notNull().default('pending'),
      /** First payroll month that deducts an instalment ("YYYY-MM"), set on approval. */
      startMonth: text(),
      decidedById: integer().references(() => employee.id, { onDelete: 'set null' }),
      decidedAt: timestamp({ withTimezone: true }),
      decisionNote: text(),
      repaidAt: timestamp({ withTimezone: true }),
      /** Last time HR changed the repayment plan, and why. */
      rescheduledAt: timestamp({ withTimezone: true }),
      rescheduleNote: text(),
      ...timestamps,
   },
   (t) => [
      index('loan_employee_status_idx').on(t.employeeId, t.status),
      index('loan_status_idx').on(t.status),
   ],
);

/** Money paid back on a loan: from a finalized payroll, or recorded by hand (e.g. cash). */
export const loanRepayment = pgTable(
   'loan_repayment',
   {
      id: serial().primaryKey(),
      loanId: integer()
         .notNull()
         .references(() => loan.id, { onDelete: 'cascade' }),
      amount: integer().notNull(),
      source: text().$type<'payroll' | 'manual'>().notNull(),
      /** Payroll month it was deducted in (payroll repayments). */
      month: text(),
      payslipId: integer().references(() => payslip.id, { onDelete: 'set null' }),
      note: text(),
      recordedById: integer().references(() => employee.id, { onDelete: 'set null' }),
      createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
   },
   (t) => [index('loan_repayment_loan_idx').on(t.loanId)],
);
