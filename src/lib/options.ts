/**
 * Option lists shared by the database enums, the forms and the filters (one source of truth).
 * Each list is `[value, label]` pairs; `values()` gives the enum values, `label()` the display text.
 */
type Options = readonly (readonly [string, string])[];

const opts = <const T extends Options>(list: T) => list;
export const values = <T extends Options>(list: T) =>
   list.map(([v]) => v) as unknown as { [K in keyof T]: T[K][0] } & [T[number][0], ...T[number][0][]];
export const label = (list: Options, value: string | null | undefined) =>
   list.find(([v]) => v === value)?.[1] ?? value ?? '';

export const GENDERS = opts([
   ['male', 'Male'],
   ['female', 'Female'],
   ['other', 'Other'],
]);
export const RELIGIONS = opts([
   ['islam', 'Islam'],
   ['hinduism', 'Hinduism'],
   ['christianity', 'Christianity'],
   ['buddhism', 'Buddhism'],
   ['other', 'Other'],
]);
export const BLOOD_GROUPS = opts([
   ['a_pos', 'A+'],
   ['a_neg', 'A−'],
   ['b_pos', 'B+'],
   ['b_neg', 'B−'],
   ['ab_pos', 'AB+'],
   ['ab_neg', 'AB−'],
   ['o_pos', 'O+'],
   ['o_neg', 'O−'],
]);
export const MARITAL_STATUSES = opts([
   ['married', 'Married'],
   ['unmarried', 'Unmarried'],
   ['other', 'Other'],
]);
export const EMPLOYMENT_TYPES = opts([
   ['full_time', 'Full time'],
   ['contractual', 'Contractual'],
   ['intern', 'Intern'],
]);
export const EMPLOYEE_STATUSES = opts([
   ['active', 'Active'],
   ['on_leave', 'On leave'],
   ['resigned', 'Resigned'],
]);
export const DEPARTMENTS = opts([
   ['engineering', 'Engineering'],
   ['product', 'Product & Design'],
   ['human_resources', 'Human Resources'],
   ['sales', 'Sales'],
   ['customer_support', 'Customer Support'],
   ['finance', 'Finance'],
   ['operations', 'Operations'],
   ['marketing', 'Marketing'],
]);
export const WORK_LOCATIONS = opts([
   ['dhaka', 'Dhaka'],
   ['chattogram', 'Chattogram'],
   ['sylhet', 'Sylhet'],
   ['rajshahi', 'Rajshahi'],
   ['khulna', 'Khulna'],
   ['remote', 'Remote'],
]);
/** Bangladesh's divisions (addresses). */
export const DIVISIONS = opts([
   ['barishal', 'Barishal'],
   ['chattogram', 'Chattogram'],
   ['dhaka', 'Dhaka'],
   ['khulna', 'Khulna'],
   ['mymensingh', 'Mymensingh'],
   ['rajshahi', 'Rajshahi'],
   ['rangpur', 'Rangpur'],
   ['sylhet', 'Sylhet'],
]);
export const COUNTRIES = opts([
   ['bangladesh', 'Bangladesh'],
   ['india', 'India'],
   ['united_kingdom', 'United Kingdom'],
   ['united_states', 'United States'],
   ['other', 'Other'],
]);
export const CONTACT_TYPES = opts([
   ['personal', 'Personal'],
   ['corporate', 'Corporate'],
]);
export const DEGREES = opts([
   ['ssc', 'SSC / O Level'],
   ['hsc', 'HSC / A Level'],
   ['diploma', 'Diploma'],
   ['bsc', 'B.Sc'],
   ['ba', 'B.A'],
   ['bcom', 'B.Com'],
   ['bba', 'BBA'],
   ['msc', 'M.Sc'],
   ['ma', 'M.A'],
   ['mba', 'MBA'],
   ['phd', 'PhD'],
]);
export const RESULTS = opts([
   ['first_division', '1st Division / Class'],
   ['second_division', '2nd Division / Class'],
   ['third_division', '3rd Division / Class'],
   ['gpa', 'GPA / CGPA'],
]);
export const ACTIVITY_CATEGORIES = opts([
   ['sports', 'Sports'],
   ['community_service', 'Community service'],
   ['employment', 'Employment'],
   ['arts', 'Arts'],
   ['hobbies', 'Hobbies'],
   ['talents', 'Talents'],
   ['social_activities', 'Social activities'],
   ['other', 'Other'],
]);
export const DEPENDENT_RELATIONS = opts([
   ['spouse', 'Spouse'],
   ['son', 'Son'],
   ['daughter', 'Daughter'],
   ['parent', 'Parent'],
]);
export const NOMINEE_RELATIONS = opts([
   ['spouse', 'Spouse'],
   ['mother', 'Mother'],
   ['father', 'Father'],
   ['son', 'Son'],
   ['daughter', 'Daughter'],
   ['sibling', 'Sibling'],
]);
export const DOCUMENT_TYPES = opts([
   ['nid', 'National ID'],
   ['passport', 'Passport'],
   ['driving_license', 'Driving licence'],
   ['certificate', 'Certificate'],
   ['cv', 'CV / Résumé'],
   ['contract', 'Contract'],
   ['other', 'Other'],
]);

export const LEAVE_STATUSES = opts([
   ['pending', 'Pending'],
   ['approved', 'Approved'],
   ['rejected', 'Rejected'],
   ['cancelled', 'Cancelled'],
]);
/** Day of week, 0 = Sunday (JavaScript's getDay()). */
export const WEEKDAYS = opts([
   ['0', 'Sunday'],
   ['1', 'Monday'],
   ['2', 'Tuesday'],
   ['3', 'Wednesday'],
   ['4', 'Thursday'],
   ['5', 'Friday'],
   ['6', 'Saturday'],
]);
