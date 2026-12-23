/**
 * Profile sections, described once and used everywhere: the zod schemas the server validates with,
 * the forms (shadcn Sheet), the tables and the read-only views are all generated from these field
 * definitions. To add a field: add it to the table in schema/app.ts and to the section here.
 */
import { z } from 'zod';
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
   MARITAL_STATUSES,
   NOMINEE_RELATIONS,
   RELIGIONS,
   RESULTS,
   WORK_LOCATIONS,
} from './options';

type Options = readonly (readonly [string, string])[];

export type FieldType =
   | 'text'
   | 'textarea'
   | 'email'
   | 'tel'
   | 'url'
   | 'date'
   | 'number'
   | 'select'
   | 'radio'
   | 'boolean'
   | 'file';

export type Field = {
   key: string;
   label: string;
   type: FieldType;
   required?: boolean;
   options?: Options;
   min?: number;
   max?: number;
   step?: number;
   /** File inputs: accepted types. */
   accept?: string;
   placeholder?: string;
   /** Takes the full form width. */
   wide?: boolean;
   /** Shown with a currency / unit suffix in tables and views. */
   unit?: string;
   /** Numbers shown as typed (years, codes): no thousands separator. */
   plain?: boolean;
};

/** An uploaded file as the forms hand it to the server (see /api/uploads). */
export const uploadedFile = z.object({
   key: z.string().min(1).max(300),
   name: z.string().max(200),
   mimeType: z.string().max(120),
   size: z.number().int().nonnegative(),
});
export type UploadedFile = z.infer<typeof uploadedFile>;

const ATTACH = 'image/*,.pdf,.doc,.docx';
const maxText = (field: Field) => (field.type === 'textarea' ? 2000 : 300);

const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v);

/** zod schema for one field (blank optional values become null). */
function fieldSchema(field: Field): z.ZodType {
   let base: z.ZodType;
   switch (field.type) {
      case 'email':
         base = z.email('Enter a valid email address').max(200);
         break;
      case 'url':
         base = z.url('Enter a full link, starting with https://').max(300);
         break;
      case 'date':
         base = z.iso.date('Pick a date');
         break;
      case 'number': {
         let n = z.coerce.number({ error: 'Enter a number' });
         if (field.min !== undefined) n = n.min(field.min, `At least ${field.min}`);
         if (field.max !== undefined) n = n.max(field.max, `At most ${field.max}`);
         base = n;
         break;
      }
      case 'select':
      case 'radio':
         base = z.enum(field.options!.map(([v]) => v) as [string, ...string[]], {
            error: 'Choose an option',
         });
         break;
      case 'boolean':
         return z.boolean().default(false);
      case 'file':
         base = uploadedFile;
         break;
      default:
         base = z
            .string()
            .trim()
            .min(1, 'Required')
            .max(maxText(field), `At most ${maxText(field)} characters`);
   }
   return field.required ? z.preprocess(blankToNull, base) : z.preprocess(blankToNull, base.nullable());
}

export const schemaFor = (fields: readonly Field[]) =>
   z.object(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f)])));

/** Validates against the fields; on failure returns a readable message ("Institution: Required"). */
export function validate(fields: readonly Field[], data: unknown) {
   const result = schemaFor(fields).safeParse(data);
   if (result.success) return { ok: true as const, data: result.data as Record<string, unknown> };
   const issue = result.error.issues[0];
   const field = fields.find((f) => f.key === issue?.path[0]);
   const message = issue?.code === 'invalid_type' && field ? 'Required' : (issue?.message ?? 'Invalid value');
   return { ok: false as const, message: field ? `${field.label}: ${message}` : message };
}

// ---------------------------------------------------------------------------------------------
// Single-record sections (columns of the employee row, or one address row)
// ---------------------------------------------------------------------------------------------

export const PERSONAL_FIELDS = [
   { key: 'firstName', label: 'First name', type: 'text', required: true },
   { key: 'lastName', label: 'Last name', type: 'text', required: true },
   { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
   { key: 'gender', label: 'Gender', type: 'radio', options: GENDERS },
] as const satisfies readonly Field[];

export const BIOGRAPHICAL_FIELDS = [
   { key: 'religion', label: 'Religion', type: 'select', options: RELIGIONS },
   { key: 'bloodGroup', label: 'Blood group', type: 'select', options: BLOOD_GROUPS },
   { key: 'nid', label: 'National ID (NID)', type: 'text' },
   { key: 'tin', label: 'TIN', type: 'text' },
   { key: 'passportNumber', label: 'Passport number', type: 'text' },
   { key: 'drivingLicenseNumber', label: 'Driving licence number', type: 'text' },
   { key: 'identificationMark', label: 'Identification mark', type: 'text', wide: true },
] as const satisfies readonly Field[];

export const FAMILY_FIELDS = [
   { key: 'fathersName', label: "Father's name", type: 'text' },
   { key: 'mothersName', label: "Mother's name", type: 'text' },
   { key: 'maritalStatus', label: 'Marital status', type: 'radio', options: MARITAL_STATUSES },
   { key: 'spouseName', label: 'Spouse name', type: 'text' },
] as const satisfies readonly Field[];

/** The profile header: how to reach the person. */
export const REACH_FIELDS = [
   { key: 'phone', label: 'Phone', type: 'tel' },
   { key: 'linkedinUrl', label: 'LinkedIn', type: 'url', placeholder: 'https://linkedin.com/in/…' },
   { key: 'facebookUrl', label: 'Facebook', type: 'url', placeholder: 'https://facebook.com/…' },
   { key: 'websiteUrl', label: 'Website', type: 'url', placeholder: 'https://…' },
] as const satisfies readonly Field[];

/** Job details: only HR can change these. */
export const JOB_FIELDS = [
   { key: 'employeeCode', label: 'Employee ID', type: 'text', required: true },
   { key: 'designation', label: 'Designation', type: 'text', required: true },
   { key: 'department', label: 'Department', type: 'select', options: DEPARTMENTS, required: true },
   { key: 'section', label: 'Section / team', type: 'text' },
   { key: 'workLocation', label: 'Work location', type: 'select', options: WORK_LOCATIONS, required: true },
   {
      key: 'employmentType',
      label: 'Employment type',
      type: 'select',
      options: EMPLOYMENT_TYPES,
      required: true,
   },
   { key: 'joiningDate', label: 'Joining date', type: 'date', required: true },
   { key: 'idCardNumber', label: 'ID card number', type: 'text' },
   { key: 'officialEmail', label: 'Official email', type: 'email', required: true },
   { key: 'status', label: 'Status', type: 'select', options: EMPLOYEE_STATUSES, required: true },
] as const satisfies readonly Field[];

export const ADDRESS_FIELDS = [
   { key: 'address', label: 'Address', type: 'text', required: true, wide: true },
   { key: 'division', label: 'Division', type: 'select', options: DIVISIONS },
   { key: 'district', label: 'District', type: 'text' },
   { key: 'postalCode', label: 'Postal code', type: 'text' },
   { key: 'country', label: 'Country', type: 'select', options: COUNTRIES, required: true },
   { key: 'contactPersonName', label: 'Contact person', type: 'text' },
   { key: 'contactNumber', label: 'Contact number', type: 'tel' },
   { key: 'email', label: 'Email', type: 'email' },
] as const satisfies readonly Field[];

// ---------------------------------------------------------------------------------------------
// List sections (an employee can have many records of each)
// ---------------------------------------------------------------------------------------------

export type ListSectionId =
   | 'contacts'
   | 'emergencyContacts'
   | 'references'
   | 'academic'
   | 'employment'
   | 'training'
   | 'activities'
   | 'dependents'
   | 'nominees'
   | 'documents';

export type ListSection = {
   id: ListSectionId;
   /** Singular noun for buttons ("Add qualification"). */
   noun: string;
   title: string;
   description: string;
   fields: readonly Field[];
   /** Field keys shown as table columns (the rest appear in the row's detail view). */
   columns: readonly string[];
   /** Keyword search runs over these fields. */
   searchable: readonly string[];
   /** Default sort: field and direction. */
   sort: readonly [string, 'asc' | 'desc'];
};

const section = (s: ListSection) => s;

export const LIST_SECTIONS = {
   contacts: section({
      id: 'contacts',
      noun: 'contact',
      title: 'Contact numbers',
      description: 'Phone numbers and emails the company can reach you on.',
      fields: [
         { key: 'type', label: 'Contact type', type: 'radio', options: CONTACT_TYPES, required: true },
         { key: 'number', label: 'Contact number', type: 'tel', required: true },
         { key: 'email', label: 'Email', type: 'email', wide: true },
      ],
      columns: ['type', 'number', 'email'],
      searchable: ['number', 'email'],
      sort: ['type', 'asc'],
   }),
   emergencyContacts: section({
      id: 'emergencyContacts',
      noun: 'emergency contact',
      title: 'Emergency contacts',
      description: 'Who to call if something happens at work.',
      fields: [
         { key: 'name', label: 'Contact person', type: 'text', required: true },
         { key: 'relation', label: 'Relation', type: 'text', required: true, placeholder: 'e.g. Brother' },
         { key: 'number', label: 'Contact number', type: 'tel', required: true },
         { key: 'email', label: 'Email', type: 'email' },
      ],
      columns: ['name', 'relation', 'number', 'email'],
      searchable: ['name', 'relation', 'number'],
      sort: ['name', 'asc'],
   }),
   references: section({
      id: 'references',
      noun: 'reference',
      title: 'References',
      description: 'People who can vouch for your work.',
      fields: [
         { key: 'name', label: 'Reference name', type: 'text', required: true },
         { key: 'organization', label: 'Organization', type: 'text', required: true },
         { key: 'designation', label: 'Designation', type: 'text' },
         { key: 'number', label: 'Contact number', type: 'tel' },
         { key: 'email', label: 'Email', type: 'email' },
         { key: 'nid', label: 'NID', type: 'text' },
      ],
      columns: ['name', 'organization', 'designation', 'number'],
      searchable: ['name', 'organization', 'designation'],
      sort: ['name', 'asc'],
   }),
   academic: section({
      id: 'academic',
      noun: 'qualification',
      title: 'Academic qualifications',
      description: 'Degrees and certificates, most recent first.',
      fields: [
         { key: 'degree', label: 'Degree', type: 'select', options: DEGREES, required: true },
         { key: 'institution', label: 'Institution', type: 'text', required: true },
         { key: 'boardOrUniversity', label: 'Board / university', type: 'text', required: true },
         { key: 'major', label: 'Major / group', type: 'text', placeholder: 'e.g. Computer Science' },
         { key: 'result', label: 'Result', type: 'select', options: RESULTS, required: true },
         { key: 'cgpa', label: 'CGPA / GPA', type: 'number', min: 0, max: 5, step: 0.01 },
         {
            key: 'passingYear',
            label: 'Passing year',
            type: 'number',
            min: 1970,
            max: 2100,
            required: true,
            plain: true,
         },
         { key: 'durationYears', label: 'Course duration (years)', type: 'number', min: 1, max: 8 },
         { key: 'attachmentKey', label: 'Certificate', type: 'file', accept: ATTACH, wide: true },
      ],
      columns: ['degree', 'institution', 'major', 'cgpa', 'passingYear', 'attachmentKey'],
      searchable: ['institution', 'boardOrUniversity', 'major'],
      sort: ['passingYear', 'desc'],
   }),
   employment: section({
      id: 'employment',
      noun: 'position',
      title: 'Employment history',
      description: 'Where you worked before joining.',
      fields: [
         { key: 'organization', label: 'Organization', type: 'text', required: true },
         { key: 'organizationAddress', label: 'Organization address', type: 'text', required: true },
         { key: 'designation', label: 'Designation', type: 'text', required: true },
         { key: 'startDate', label: 'Start date', type: 'date', required: true },
         { key: 'endDate', label: 'End date', type: 'date' },
         { key: 'lastGrossSalary', label: 'Last gross salary', type: 'number', min: 0, unit: 'BDT' },
         { key: 'description', label: 'Responsibilities', type: 'textarea', wide: true },
         { key: 'attachmentKey', label: 'Experience letter', type: 'file', accept: ATTACH, wide: true },
      ],
      columns: ['organization', 'designation', 'startDate', 'endDate', 'attachmentKey'],
      searchable: ['organization', 'designation', 'organizationAddress'],
      sort: ['startDate', 'desc'],
   }),
   training: section({
      id: 'training',
      noun: 'training',
      title: 'Training & certifications',
      description: 'Courses, workshops and certifications.',
      fields: [
         { key: 'title', label: 'Training title', type: 'text', required: true, wide: true },
         {
            key: 'durationHours',
            label: 'Duration (hours)',
            type: 'number',
            min: 1,
            max: 5000,
            required: true,
         },
         { key: 'fee', label: 'Training fee', type: 'number', min: 0, unit: 'BDT' },
         { key: 'content', label: 'Topics covered', type: 'text', required: true, wide: true },
         { key: 'institution', label: 'Institution', type: 'text' },
         { key: 'institutionAddress', label: 'Institution address', type: 'text' },
         { key: 'fundedBy', label: 'Funded by', type: 'text', placeholder: 'e.g. Company' },
         { key: 'certificateAchieved', label: 'Certificate achieved', type: 'boolean' },
         { key: 'startDate', label: 'Start date', type: 'date' },
         { key: 'endDate', label: 'End date', type: 'date' },
         { key: 'attachmentKey', label: 'Certificate', type: 'file', accept: ATTACH, wide: true },
      ],
      columns: ['title', 'institution', 'durationHours', 'startDate', 'certificateAchieved', 'attachmentKey'],
      searchable: ['title', 'content', 'institution', 'fundedBy'],
      sort: ['startDate', 'desc'],
   }),
   activities: section({
      id: 'activities',
      noun: 'activity',
      title: 'Extracurricular activities',
      description: 'Sports, arts, volunteering and everything you enjoy outside work.',
      fields: [
         { key: 'category', label: 'Category', type: 'select', options: ACTIVITY_CATEGORIES, required: true },
         { key: 'activity', label: 'Activity', type: 'text', required: true, placeholder: 'e.g. Football' },
         { key: 'details', label: 'Details', type: 'textarea', wide: true },
      ],
      columns: ['category', 'activity', 'details'],
      searchable: ['activity', 'details'],
      sort: ['category', 'asc'],
   }),
   dependents: section({
      id: 'dependents',
      noun: 'dependent',
      title: 'Dependents',
      description: 'Family members covered by your benefits.',
      fields: [
         { key: 'name', label: 'Name', type: 'text', required: true },
         {
            key: 'relation',
            label: 'Relationship',
            type: 'select',
            options: DEPENDENT_RELATIONS,
            required: true,
         },
         { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
         { key: 'gender', label: 'Gender', type: 'radio', options: GENDERS, required: true },
      ],
      columns: ['name', 'relation', 'dateOfBirth', 'gender'],
      searchable: ['name'],
      sort: ['name', 'asc'],
   }),
   nominees: section({
      id: 'nominees',
      noun: 'nominee',
      title: 'Nominees',
      description: 'Who receives your benefits. Shares can add up to 100%.',
      fields: [
         { key: 'name', label: 'Name', type: 'text', required: true },
         {
            key: 'relation',
            label: 'Relationship',
            type: 'select',
            options: NOMINEE_RELATIONS,
            required: true,
         },
         { key: 'proportion', label: 'Share (%)', type: 'number', min: 1, max: 100, step: 5, required: true },
         { key: 'phone', label: 'Phone', type: 'tel' },
         { key: 'nidOrBirthCertificate', label: 'NID / birth certificate no.', type: 'text' },
         { key: 'address', label: 'Address', type: 'text' },
         { key: 'photoKey', label: 'Photo', type: 'file', accept: 'image/*', wide: true },
      ],
      columns: ['photoKey', 'name', 'relation', 'proportion', 'phone', 'nidOrBirthCertificate'],
      searchable: ['name', 'phone', 'address'],
      sort: ['proportion', 'desc'],
   }),
   documents: section({
      id: 'documents',
      noun: 'document',
      title: 'Documents',
      description: 'Scanned IDs, certificates and contracts (images, PDF or Word, up to 4 MB).',
      fields: [
         { key: 'type', label: 'Document type', type: 'select', options: DOCUMENT_TYPES, required: true },
         { key: 'title', label: 'Title', type: 'text', required: true },
         { key: 'file', label: 'File', type: 'file', accept: ATTACH, required: true, wide: true },
      ],
      columns: ['type', 'title', 'file', 'createdAt'],
      searchable: ['title'],
      sort: ['createdAt', 'desc'],
   }),
} as const satisfies Record<ListSectionId, ListSection>;

export const LIST_SECTION_IDS = Object.keys(LIST_SECTIONS) as ListSectionId[];

/** Largest upload accepted (Vercel functions take request bodies up to 4.5 MB). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
