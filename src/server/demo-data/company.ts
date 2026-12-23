/**
 * The demo company: ~60 synthetic employees with a manager hierarchy and filled-in profiles.
 * Every name, number and former employer here is made up (institutions are public universities).
 * Deterministic (seeded PRNG), so every reset produces the same company.
 */
import { eq } from 'drizzle-orm';
import type { Db } from '@/server/db';
import {
   academicQualification,
   contact,
   dependent,
   emergencyContact,
   employee,
   employeeAddress,
   employmentHistory,
   extracurricular,
   nominee,
   reference,
   training,
} from '@/server/db/schema';

function createRandom(seed = 20_231_214) {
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

const MALE = [
   'Arif',
   'Tanvir',
   'Rakib',
   'Sabbir',
   'Imran',
   'Fahim',
   'Mehedi',
   'Habib',
   'Kamal',
   'Sohel',
   'Asif',
   'Nayeem',
   'Shakil',
   'Rashed',
   'Tahmid',
   'Zahid',
   'Mahin',
   'Raihan',
   'Ashik',
   'Farhan',
   'Saif',
   'Rifat',
];
const FEMALE = [
   'Nusrat',
   'Farhana',
   'Sadia',
   'Nadia',
   'Tasnim',
   'Lamia',
   'Sumaiya',
   'Anika',
   'Tania',
   'Rupa',
   'Mitu',
   'Shirin',
   'Priya',
   'Ishrat',
   'Maliha',
   'Raisa',
   'Fariha',
   'Samira',
   'Afsana',
   'Jannat',
];
const LAST = [
   'Hossain',
   'Rahman',
   'Ahmed',
   'Islam',
   'Chowdhury',
   'Khan',
   'Uddin',
   'Akter',
   'Sarker',
   'Kabir',
   'Hasan',
   'Alam',
   'Siddique',
   'Talukder',
   'Biswas',
   'Saha',
   'Karim',
   'Haque',
   'Mahmud',
   'Nabi',
];

type Dept = (typeof employee.$inferInsert)['department'];
/** Department → [head title, team titles, sections]. */
const DEPTS: Record<Dept, { head: string; titles: string[]; sections: string[]; size: number }> = {
   engineering: {
      head: 'Head of Engineering',
      titles: [
         'Software Engineer',
         'Senior Software Engineer',
         'QA Engineer',
         'DevOps Engineer',
         'Engineering Manager',
      ],
      sections: ['Platform', 'Web', 'Mobile', 'Quality'],
      size: 14,
   },
   product: {
      head: 'Head of Product',
      titles: ['Product Designer', 'Product Manager', 'UX Researcher'],
      sections: ['Design', 'Product'],
      size: 6,
   },
   human_resources: {
      head: 'HR Manager',
      titles: ['HR Executive', 'Talent Acquisition Specialist', 'Payroll Officer'],
      sections: ['People Ops', 'Recruitment'],
      size: 5,
   },
   sales: {
      head: 'Head of Sales',
      titles: ['Sales Executive', 'Key Account Manager', 'Business Development Officer'],
      sections: ['Corporate', 'SME'],
      size: 8,
   },
   customer_support: {
      head: 'Support Manager',
      titles: ['Support Specialist', 'Senior Support Specialist', 'Onboarding Specialist'],
      sections: ['Tier 1', 'Tier 2'],
      size: 8,
   },
   finance: {
      head: 'Finance Manager',
      titles: ['Accountant', 'Senior Accountant', 'Finance Analyst'],
      sections: ['Accounts', 'Treasury'],
      size: 5,
   },
   operations: {
      head: 'Head of Operations',
      titles: ['Operations Executive', 'Facilities Officer', 'Procurement Officer'],
      sections: ['Admin', 'Procurement'],
      size: 6,
   },
   marketing: {
      head: 'Marketing Manager',
      titles: ['Content Writer', 'Digital Marketing Executive', 'Brand Designer'],
      sections: ['Growth', 'Brand'],
      size: 5,
   },
};

const UNIVERSITIES = [
   'University of Dhaka',
   'Bangladesh University of Engineering and Technology',
   'North South University',
   'BRAC University',
   'Jahangirnagar University',
   'University of Chittagong',
   'Shahjalal University of Science and Technology',
   'Independent University, Bangladesh',
   'Rajshahi University',
   'Khulna University',
];
const COLLEGES = [
   'Notre Dame College',
   'Dhaka College',
   'Holy Cross College',
   'Chittagong College',
   'Rajuk Uttara Model College',
];
const MAJORS: Record<string, string[]> = {
   engineering: ['Computer Science', 'Software Engineering', 'Electrical Engineering'],
   product: ['Computer Science', 'Fine Arts', 'Psychology'],
   human_resources: ['Human Resource Management', 'Business Administration'],
   sales: ['Marketing', 'Business Administration'],
   customer_support: ['English', 'Business Administration', 'Sociology'],
   finance: ['Accounting', 'Finance'],
   operations: ['Supply Chain Management', 'Business Administration'],
   marketing: ['Marketing', 'Mass Communication', 'English'],
};
/** Former employers: all fictional. */
const PAST_ORGS = [
   'Nimbus Software Ltd.',
   'Padma Telecom Services',
   'Brightline Retail',
   'Kotha Media House',
   'Meghna Logistics',
   'Sonali Fintech',
   'Shapla Consulting',
   'Jamuna Digital',
   'Tistaa Health',
   'Karnaphuli Traders',
];
const TRAININGS: [string, string, string][] = [
   ['Effective Communication at Work', 'Communication, feedback, presentations', 'People Skills Institute'],
   ['AWS Cloud Practitioner', 'Cloud fundamentals, IAM, billing', 'Cloud Academy BD'],
   ['Leadership Essentials', 'Coaching, delegation, one-on-ones', 'Leaders Hub'],
   ['Advanced Excel for Business', 'Pivot tables, lookups, dashboards', 'Skill Up Centre'],
   ['Customer Experience Fundamentals', 'Empathy, escalation, CSAT', 'Service First Academy'],
   ['Agile & Scrum', 'Sprints, estimation, retrospectives', 'Agile Bangladesh'],
   ['Workplace Safety & First Aid', 'First aid, fire safety, evacuation', 'Red Crescent Training'],
];
const ACTIVITIES: [string, string][] = [
   ['sports', 'Football'],
   ['sports', 'Cricket'],
   ['sports', 'Badminton'],
   ['arts', 'Photography'],
   ['arts', 'Singing'],
   ['community_service', 'Blood donation drives'],
   ['hobbies', 'Gardening'],
   ['hobbies', 'Reading'],
   ['talents', 'Public speaking'],
   ['social_activities', 'Debate club mentor'],
];
const DISTRICTS: Record<string, string[]> = {
   dhaka: ['Dhaka', 'Gazipur', 'Narayanganj', 'Tangail'],
   chattogram: ['Chattogram', "Cox's Bazar", 'Cumilla'],
   sylhet: ['Sylhet', 'Moulvibazar'],
   rajshahi: ['Rajshahi', 'Bogura'],
   khulna: ['Khulna', 'Jashore'],
};
const AREAS = [
   'Mirpur',
   'Uttara',
   'Dhanmondi',
   'Mohammadpur',
   'Banani',
   'Bashundhara',
   'Badda',
   'Rampura',
   'Agrabad',
   'Zindabazar',
];

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const date = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Fills company `orgId` with ~60 demo employees and their profile records. */
export async function seedCompany(db: Db, orgId: number) {
   const r = createRandom();
   const thisYear = new Date().getFullYear();
   let seq = 0;
   let phoneSeq = 1_000_000;
   const phone = () => `+880 17${String(phoneSeq++).slice(-8)}`;

   type Plan = Omit<typeof employee.$inferInsert, 'organizationId'> & {
      female: boolean;
      level: 'ceo' | 'head' | 'staff';
   };
   const plans: Plan[] = [];
   const person = (female: boolean) => {
      const first = female ? r.pick(FEMALE) : r.pick(MALE);
      const last = r.pick(LAST);
      return { first, last };
   };
   const make = (
      dept: Dept,
      designation: string,
      level: Plan['level'],
      female: boolean,
      fixed?: { first: string; last: string },
   ) => {
      const { first, last } = fixed ?? person(female);
      seq += 1;
      const joinYear = level === 'ceo' ? 2012 : level === 'head' ? r.int(2013, 2018) : r.int(2016, thisYear);
      plans.push({
         female,
         level,
         employeeCode: `EMP-${pad(seq, 4)}`,
         firstName: first,
         lastName: last,
         designation,
         department: dept,
         section: level === 'staff' ? r.pick(DEPTS[dept].sections) : null,
         workLocation: r.chance(0.7)
            ? 'dhaka'
            : r.pick(['chattogram', 'sylhet', 'rajshahi', 'khulna', 'remote'] as const),
         employmentType:
            level !== 'staff'
               ? 'full_time'
               : r.chance(0.82)
                 ? 'full_time'
                 : r.chance(0.5)
                   ? 'contractual'
                   : 'intern',
         joiningDate: date(joinYear, r.int(1, 12), r.int(1, 28)),
         idCardNumber: String(r.int(100000, 999999)),
         officialEmail: `${first}.${last}${seq}`.toLowerCase() + '@example.com',
         phone: phone(),
         status: level === 'staff' && r.chance(0.05) ? 'on_leave' : 'active',
         dateOfBirth: date(
            level === 'staff' ? r.int(1988, 2001) : r.int(1975, 1987),
            r.int(1, 12),
            r.int(1, 28),
         ),
         gender: female ? 'female' : 'male',
         religion: r.chance(0.85) ? 'islam' : r.pick(['hinduism', 'christianity', 'buddhism'] as const),
         bloodGroup: r.pick([
            'a_pos',
            'b_pos',
            'o_pos',
            'ab_pos',
            'a_neg',
            'b_neg',
            'o_neg',
            'ab_neg',
         ] as const),
         nid: String(r.int(1_000_000_000, 9_999_999_999)),
         tin: r.chance(0.7) ? String(r.int(100_000_000_000, 999_999_999_999)) : null,
         passportNumber: r.chance(0.4) ? `A${r.int(10_000_000, 99_999_999)}` : null,
         fathersName: `${r.pick(MALE)} ${last}`,
         mothersName: `${r.pick(FEMALE)} ${r.pick(LAST)}`,
         maritalStatus: r.chance(0.55) ? 'married' : 'unmarried',
         linkedinUrl: r.chance(0.5) ? `https://linkedin.com/in/${first}-${last}-${seq}`.toLowerCase() : null,
      });
   };

   // The demo accounts are the first two people: the HR manager (admin) and a software engineer.
   make('human_resources', 'HR Manager', 'head', true, { first: 'Nusrat', last: 'Jahan' });
   make('engineering', 'Software Engineer', 'staff', false, { first: 'Tanvir', last: 'Ahmed' });
   make('operations', 'Chief Executive Officer', 'ceo', false, { first: 'Kamal', last: 'Haque' });
   for (const [dept, info] of Object.entries(DEPTS) as [Dept, (typeof DEPTS)[Dept]][]) {
      if (dept !== 'human_resources') make(dept, info.head, 'head', r.chance(0.4));
      const staff = info.size - 1 - (dept === 'human_resources' || dept === 'engineering' ? 1 : 0);
      for (let i = 0; i < staff; i++) make(dept, r.pick(info.titles), 'staff', r.chance(0.45));
   }

   const rows = await db
      .insert(employee)
      .values(plans.map(({ female: _f, level: _l, ...p }) => ({ ...p, organizationId: orgId })))
      .returning({ id: employee.id, department: employee.department, designation: employee.designation });

   // Hierarchy: CEO ← department heads ← staff.
   const ceo = rows.find((e) => e.designation === 'Chief Executive Officer')!;
   const headOf = new Map<Dept, number>();
   rows.forEach((e, i) => {
      if (plans[i]!.level === 'head') headOf.set(e.department, e.id);
   });
   for (const [i, e] of rows.entries()) {
      const level = plans[i]!.level;
      const managerId =
         level === 'ceo' ? null : level === 'head' ? ceo.id : (headOf.get(e.department) ?? ceo.id);
      if (managerId) await db.update(employee).set({ managerId }).where(eqId(e.id));
   }

   // Profile records.
   const addresses: (typeof employeeAddress.$inferInsert)[] = [];
   const contacts: (typeof contact.$inferInsert)[] = [];
   const emergencies: (typeof emergencyContact.$inferInsert)[] = [];
   const refs: (typeof reference.$inferInsert)[] = [];
   const academics: (typeof academicQualification.$inferInsert)[] = [];
   const jobs: (typeof employmentHistory.$inferInsert)[] = [];
   const trainings: (typeof training.$inferInsert)[] = [];
   const activities: (typeof extracurricular.$inferInsert)[] = [];
   const dependents: (typeof dependent.$inferInsert)[] = [];
   const nominees: (typeof nominee.$inferInsert)[] = [];

   const sameUniversity = () => {
      const u = r.pick(UNIVERSITIES);
      return { institution: u, boardOrUniversity: u };
   };
   for (const [i, e] of rows.entries()) {
      const p = plans[i]!;
      const division = r.pick(Object.keys(DISTRICTS)) as keyof typeof DISTRICTS;
      const present = {
         address: `House ${r.int(1, 120)}, Road ${r.int(1, 30)}, ${r.pick(AREAS)}`,
         division: 'dhaka' as const,
         district: 'Dhaka',
         postalCode: String(r.int(1200, 1230)),
      };
      addresses.push({
         employeeId: e.id,
         kind: 'present',
         ...present,
         country: 'bangladesh',
         contactPersonName: p.fathersName,
         contactNumber: phone(),
      });
      if (r.chance(0.9)) {
         addresses.push({
            employeeId: e.id,
            kind: 'permanent',
            address: `Village ${r.pick(['Char', 'Pukur', 'Bagan', 'Nodi'])}para, ${r.pick(DISTRICTS[division]!)}`,
            division: division as 'dhaka',
            district: r.pick(DISTRICTS[division]!),
            postalCode: String(r.int(3000, 9400)),
            country: 'bangladesh',
         });
      }
      contacts.push({ employeeId: e.id, type: 'corporate', number: p.phone!, email: p.officialEmail });
      if (r.chance(0.8))
         contacts.push({
            employeeId: e.id,
            type: 'personal',
            number: phone(),
            email: `${p.firstName}${r.int(10, 99)}@mail.example`.toLowerCase(),
         });
      if (r.chance(0.9))
         emergencies.push({
            employeeId: e.id,
            name:
               p.maritalStatus === 'married'
                  ? `${r.pick(p.female ? MALE : FEMALE)} ${p.lastName}`
                  : p.fathersName!,
            relation: p.maritalStatus === 'married' ? 'Spouse' : 'Father',
            number: phone(),
         });
      if (r.chance(0.6))
         refs.push({
            employeeId: e.id,
            name: `${r.pick(MALE)} ${r.pick(LAST)}`,
            organization: r.pick(PAST_ORGS),
            designation: r.pick(['Manager', 'Team Lead', 'Director']),
            number: phone(),
         });

      const birthYear = Number(p.dateOfBirth!.slice(0, 4));
      const major = r.pick(MAJORS[e.department]!);
      academics.push({
         employeeId: e.id,
         degree: 'hsc',
         institution: r.pick(COLLEGES),
         boardOrUniversity: r.pick(['Dhaka Board', 'Chattogram Board', 'Rajshahi Board']),
         major: 'Science',
         result: 'gpa',
         cgpa: Number((4 + r.int(0, 100) / 100).toFixed(2)),
         passingYear: birthYear + 18,
         durationYears: 2,
      });
      academics.push({
         employeeId: e.id,
         degree: e.department === 'engineering' ? 'bsc' : r.pick(['bba', 'ba', 'bsc'] as const),
         ...sameUniversity(),
         major,
         result: 'gpa',
         cgpa: Number((3 + r.int(0, 95) / 100).toFixed(2)),
         passingYear: birthYear + 23,
         durationYears: 4,
      });
      if (p.level !== 'staff' || r.chance(0.3))
         academics.push({
            employeeId: e.id,
            degree: r.pick(['mba', 'msc', 'ma'] as const),
            ...sameUniversity(),
            major,
            result: 'gpa',
            cgpa: Number((3.2 + r.int(0, 75) / 100).toFixed(2)),
            passingYear: birthYear + 25,
            durationYears: 2,
         });

      const careerStart = birthYear + 23;
      const joinYear = Number(p.joiningDate.slice(0, 4));
      if (joinYear - careerStart >= 2) {
         const mid = careerStart + Math.floor((joinYear - careerStart) / 2);
         jobs.push({
            employeeId: e.id,
            organization: r.pick(PAST_ORGS),
            organizationAddress: `${r.pick(AREAS)}, Dhaka`,
            designation: `Junior ${p.designation.replace(/^(Senior|Head of|Chief) /, '')}`,
            startDate: date(careerStart, r.int(1, 12), 1),
            endDate: date(mid, r.int(1, 12), 28),
            lastGrossSalary: r.int(25, 60) * 1000,
            description: 'Day-to-day work in a small team; trained new joiners.',
         });
         if (joinYear - mid >= 2)
            jobs.push({
               employeeId: e.id,
               organization: r.pick(PAST_ORGS),
               organizationAddress: `${r.pick(AREAS)}, Dhaka`,
               designation: p.designation.replace(/^Chief Executive Officer$/, 'Managing Director'),
               startDate: date(mid + 1, r.int(1, 12), 1),
               endDate: date(joinYear, r.int(1, 12), 1),
               lastGrossSalary: r.int(60, 180) * 1000,
            });
      }
      for (let t = r.int(0, 3); t > 0; t--) {
         const [title, content, institution] = r.pick(TRAININGS);
         const year = r.int(Math.max(joinYear, thisYear - 6), thisYear);
         trainings.push({
            employeeId: e.id,
            title,
            content,
            institution,
            institutionAddress: 'Dhaka',
            durationHours: r.pick([8, 16, 24, 40]),
            fee: r.pick([0, 5000, 12000, 25000]),
            fundedBy: r.chance(0.7) ? 'Company' : 'Self',
            certificateAchieved: r.chance(0.8),
            startDate: date(year, r.int(1, 11), r.int(1, 20)),
            endDate: date(year, r.int(11, 12), 28),
         });
      }
      for (let a = r.int(0, 3); a > 0; a--) {
         const [category, activity] = r.pick(ACTIVITIES);
         activities.push({ employeeId: e.id, category: category as 'sports', activity });
      }
      if (p.maritalStatus === 'married') {
         dependents.push({
            employeeId: e.id,
            name: `${r.pick(p.female ? MALE : FEMALE)} ${p.lastName}`,
            relation: 'spouse',
            gender: p.female ? 'male' : 'female',
            dateOfBirth: date(birthYear + r.int(-2, 3), r.int(1, 12), r.int(1, 28)),
         });
         for (let c = r.int(0, 2); c > 0; c--) {
            const girl = r.chance(0.5);
            dependents.push({
               employeeId: e.id,
               name: `${r.pick(girl ? FEMALE : MALE)} ${p.lastName}`,
               relation: girl ? 'daughter' : 'son',
               gender: girl ? 'female' : 'male',
               dateOfBirth: date(r.int(2012, thisYear - 1), r.int(1, 12), r.int(1, 28)),
            });
         }
      }
      // Most people have nominees adding up to 100%; some still have to finish it.
      if (r.chance(0.8)) {
         const shares = p.maritalStatus === 'married' ? [60, 40] : r.chance(0.5) ? [100] : [50, 50];
         const relations =
            p.maritalStatus === 'married' ? (['spouse', 'mother'] as const) : (['mother', 'father'] as const);
         const complete = r.chance(0.85);
         shares.forEach((share, k) => {
            if (!complete && k > 0) return;
            nominees.push({
               employeeId: e.id,
               name:
                  relations[k] === 'spouse'
                     ? `${r.pick(p.female ? MALE : FEMALE)} ${p.lastName}`
                     : relations[k] === 'father'
                       ? p.fathersName!
                       : p.mothersName!,
               relation: relations[k]!,
               proportion: share,
               phone: phone(),
            });
         });
      }
   }

   const insertAll = async <T>(table: Parameters<Db['insert']>[0], list: T[]) => {
      for (let i = 0; i < list.length; i += 500) {
         // oxlint-disable-next-line typescript/no-explicit-any
         if (list.length) await db.insert(table).values(list.slice(i, i + 500) as any);
      }
   };
   await insertAll(employeeAddress, addresses);
   await insertAll(contact, contacts);
   await insertAll(emergencyContact, emergencies);
   await insertAll(reference, refs);
   await insertAll(academicQualification, academics);
   await insertAll(employmentHistory, jobs);
   await insertAll(training, trainings);
   await insertAll(extracurricular, activities);
   await insertAll(dependent, dependents);
   await insertAll(nominee, nominees);

   return { employees: rows.length, hrEmployeeId: rows[0]!.id, staffEmployeeId: rows[1]!.id };
}

const eqId = (id: number) => eq(employee.id, id);
