import {
   boolean,
   date,
   index,
   integer,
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

export const employee = pgTable(
   'employee',
   {
      id: serial().primaryKey(),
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
      uniqueIndex('employee_code_idx').on(t.employeeCode),
      uniqueIndex('employee_user_idx').on(t.userId),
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
   id: smallint().primaryKey(),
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
   ...timestamps,
});

export const leaveType = pgTable(
   'leave_type',
   {
      id: serial().primaryKey(),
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
   (t) => [uniqueIndex('leave_type_code_idx').on(t.code)],
);

export const holiday = pgTable(
   'holiday',
   {
      id: serial().primaryKey(),
      date: date({ mode: 'string' }).notNull(),
      name: text().notNull(),
      ...timestamps,
   },
   (t) => [uniqueIndex('holiday_date_idx').on(t.date)],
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
      uniqueIndex('notification_user_dedupe_idx').on(t.userId, t.dedupeKey),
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
