-- Row-level security: tenant isolation enforced by Postgres itself.
--
-- Company-scoped requests run inside a transaction that does `SET LOCAL ROLE hris_app` and sets
-- `app.org_id` (see withOrgScope in src/server/db/index.ts). The policies below only apply to that
-- role: it can see and write a single company's rows. The owner role (migrations, seed, demo
-- reset, sign-in, platform admin) isn't subject to them. `current_setting('app.org_id')` without
-- a default errors when unset, so a scope that forgot to set the company fails closed.
--
-- NEW TABLES: grants come from the default privileges below, but every new company-level table
-- also needs ENABLE ROW LEVEL SECURITY and a policy here (or in a later migration).

DO $$ BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hris_app') THEN
      CREATE ROLE hris_app NOLOGIN;
   END IF;
END $$;--> statement-breakpoint
GRANT hris_app TO CURRENT_USER;--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO hris_app;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO hris_app;--> statement-breakpoint
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO hris_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hris_app;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO hris_app;--> statement-breakpoint
ALTER TABLE "organization" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "organization" TO hris_app
   USING ("id" = current_setting('app.org_id')::integer)
   WITH CHECK ("id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "member" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "member" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "employee" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "employee" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "org_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "org_setting" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "leave_type" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "leave_type" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "holiday" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "holiday" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "notification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "notification" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "payroll_run" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "payroll_run" TO hris_app
   USING ("organization_id" = current_setting('app.org_id')::integer)
   WITH CHECK ("organization_id" = current_setting('app.org_id')::integer);--> statement-breakpoint
ALTER TABLE "employee_address" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "employee_address" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "contact" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "contact" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "emergency_contact" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "emergency_contact" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "reference" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "reference" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "academic_qualification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "academic_qualification" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "employment_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "employment_history" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "training" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "training" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "extracurricular" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "extracurricular" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "dependent" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "dependent" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "nominee" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "nominee" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "document" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "document" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "attendance" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "leave_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "leave_request" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "attendance_correction" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "attendance_correction" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "salary_structure" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "salary_structure" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "payslip" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "payslip" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "loan" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "loan" TO hris_app
   USING ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("employee_id" IN (SELECT e."id" FROM "employee" e WHERE e."organization_id" = current_setting('app.org_id')::integer));--> statement-breakpoint
ALTER TABLE "loan_repayment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation" ON "loan_repayment" TO hris_app
   USING ("loan_id" IN (SELECT l."id" FROM "loan" l JOIN "employee" e ON e."id" = l."employee_id" WHERE e."organization_id" = current_setting('app.org_id')::integer))
   WITH CHECK ("loan_id" IN (SELECT l."id" FROM "loan" l JOIN "employee" e ON e."id" = l."employee_id" WHERE e."organization_id" = current_setting('app.org_id')::integer));
