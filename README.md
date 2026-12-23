<p align="center">
   <img src="public/icon-512.png" alt="HRIS icon" width="96" height="96" />
</p>

<h1 align="center">HRIS</h1>

A people-first HR information system: every employee keeps their own profile up to date (personal and
family details, addresses, contacts, qualifications, employment history, training, activities,
dependents, nominees and documents), and HR gets a directory of the whole company.

Next.js 16 · tRPC 11 · Better Auth · Drizzle ORM · Postgres (PGlite locally, Neon on Vercel) · Vercel Blob ·
Tailwind CSS 4 · shadcn/ui on Base UI · TanStack Query · TanStack Charts · Bun

## Run locally (no accounts needed)

```bash
bun install
cp .env.example .env.local   # set BETTER_AUTH_SECRET (openssl rand -base64 32)
bun run dev
```

With no `DATABASE_URL`, an embedded **PGlite** database is created in `./.pglite`, migrated and seeded on
first start with a demo company of ~60 synthetic employees. Uploaded files go to `./.data/storage`.

| Account                         | Who                                  | Can do                                                                 |
| ------------------------------- | ------------------------------------ | ---------------------------------------------------------------------- |
| `superadmin` / `superadmin123`¹ | Platform admin                       | Creates companies and their first HR admin (`/platform`); no HR access |
| `admin` / `admin12345`          | Nusrat Jahan, HR of the demo company | Everything, for every employee of the demo company                     |
| `employee` / `password123`      | Tanvir Ahmed, Software Engineer      | Their own profile, attendance, leave, payslips and loans               |

¹ Local only. On Vercel the platform admin is created only if `SEED_SUPERADMIN_PASSWORD` (12+ characters) is set.

On the sign-in page, **Demo as HR** signs in as the HR manager and **Demo as employee** as Tanvir Ahmed, no password needed.

## Companies (multi-tenant)

One deployment serves many companies, each with its own employees, settings, leave types, holidays,
payroll and files. Every API call is scoped to the signed-in person's **active company**; someone who
belongs to several companies switches in the user menu.

- **New companies** are created by the platform admin on `/platform` (no self sign-up), with default
  work rules, leave types and holidays plus a first HR admin who gets a one-time password.
- **HR is per company**: being HR in one company gives no access to another.
- **The demo company** is the only one the nightly reset (and every deploy) wipes and reseeds.
- **Two layers of isolation.** The API scopes every query to the active company, and Postgres
  row-level security enforces it again: company requests run in a transaction as the restricted
  `hris_app` role with `app.org_id` set (`withOrgScope` in `src/server/db/index.ts`), and policies
  (`drizzle/0008_row_level_security.sql`) only let that role see and write that company's rows.
  **A new company-level table needs a policy too.**
- `bun run test:isolation` checks that a second company can't read or change the demo company's data
  through any API call, and that the database itself refuses unfiltered cross-company queries (run
  `bun run db:fresh` first).

## What's inside

- **Overview:** a greeting, profile completeness with a checklist that links to what's missing, your
  manager and teammates. HR also sees headcount, people per department (TanStack Charts), the
  employment-type mix, upcoming birthdays and the newest joiners.
- **Profile** (`/profile`, and `/employees/:id` for HR): a header with photo upload, employee ID, job,
  manager and contact links, then sections:
   - Basic info: general (personal, family, biographical), present / permanent address, contact
     numbers, emergency contacts, references
   - Job details (HR edits; includes who the person reports to)
   - Academic qualifications, employment history, training & certifications, extracurricular
     activities (each with an optional certificate / letter upload)
   - Dependents & nominees (nominee shares are capped at 100% in total)
   - Documents (images, PDF or Word up to 4 MB)
- **Directory** (HR): search, filters (department, location, type, status), cards or table, paging
  on the database, Excel export of the filtered list, and **Add employee**.

## One definition per section

Every section is described once in [`src/lib/sections.ts`](src/lib/sections.ts) (fields, types,
options, required flags, table columns). From that single definition the app builds:

- the **zod schema** the server validates with (readable 400s such as "Institution: Required"),
- the **form** (shadcn Sheet with the right control per field: input, select, radio, switch, date,
  file upload), validated in the browser with the same schema,
- the **table** and the **read-only views** (labels instead of codes, dates, units, file links).

Adding a field means one line here plus the column in `src/server/db/schema/app.ts`.

## Access rules

- Employees can read and edit **only their own** profile; HR can read and edit everyone's.
- **Job details** (designation, department, manager, employment type, status, …) are HR-only.
- Files are namespaced per employee (`employees/<id>/…`); the server rejects a form that tries to
  attach another employee's file, and `/api/files/*` serves a file only to its owner and HR.
- Uploads accept images, PDF and Word documents up to 4 MB.

## Design

Light by default, warm off-white surfaces, aubergine text, a plum-indigo primary with rose-coral and
apricot accents, generous radii and Plus Jakarta Sans. Navigation is a top bar with pill tabs (no
sidebar). Tokens live in `src/app/globals.css`; the mark (two colleagues and a spark) is
`src/components/brand/logo-mark.tsx`.

## Deploy to Vercel

1. Import the repo in Vercel (`vercel.json` sets Bun, the build and the `sin1` region).
2. Storage → **Neon** (adds `DATABASE_URL` / `DATABASE_URL_UNPOOLED`) and Storage → **Blob**, access
   **Private** (adds `BLOB_READ_WRITE_TOKEN`).
3. Environment variables: `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `CRON_SECRET`, and
   `BETTER_AUTH_URL` (your production URL). Optional: `DEMO_MODE=off` hides the demo login.
4. Deploy. Every build runs `db:fresh`: it migrates Neon, wipes every table and uploaded file, and
   reloads the demo company.
5. Vercel Cron calls `/api/cron/reset-demo` nightly at 00:00 Asia/Dhaka to do the same.

For real use: set `DEMO_MODE=off`, change `vercel-build` to `bun run db:migrate && bun run build`, and
create the first HR account on an empty database with `ADMIN_PASSWORD='…' bun run db:bootstrap`.

## Scripts

| Script                | What it does                                            |
| --------------------- | ------------------------------------------------------- |
| `bun run dev`         | Dev server (PGlite is migrated + seeded on first start) |
| `bun run build/start` | Production build / server                               |
| `bun run typecheck`   | `next typegen` + `tsc --noEmit`                         |
| `bun run lint`        | oxlint (`lint:fix` to auto-fix)                         |
| `bun run format`      | oxfmt                                                   |
| `bun run db:generate` | SQL migration from `src/server/db/schema`               |
| `bun run db:migrate`  | Apply migrations                                        |
| `bun run db:seed`     | Seed an empty database with the demo company            |
| `bun run db:fresh`    | Migrate, wipe everything (rows and files) and reseed    |
| `bun run db:studio`   | Drizzle Studio                                          |
