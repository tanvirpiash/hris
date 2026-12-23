CREATE TYPE "public"."member_role" AS ENUM('hr', 'employee');--> statement-breakpoint
CREATE TABLE "member" (
	"id" serial PRIMARY KEY NOT NULL,
	"organization_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"role" "member_role" DEFAULT 'employee' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Existing data (single-company installs) becomes company 1, the demo company.
INSERT INTO "organization" ("id", "name", "slug", "is_demo") VALUES (1, 'Demo company', 'demo', true);--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('organization', 'id'), 1);--> statement-breakpoint
DROP INDEX "employee_code_idx";--> statement-breakpoint
DROP INDEX "employee_user_idx";--> statement-breakpoint
DROP INDEX "holiday_date_idx";--> statement-breakpoint
DROP INDEX "leave_type_code_idx";--> statement-breakpoint
DROP INDEX "notification_user_dedupe_idx";--> statement-breakpoint
DROP INDEX "payroll_run_month_idx";--> statement-breakpoint
ALTER TABLE "employee" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "employee" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "holiday" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "holiday" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "leave_type" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "leave_type" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_setting" DROP COLUMN "id";--> statement-breakpoint
ALTER TABLE "org_setting" ADD PRIMARY KEY ("organization_id");--> statement-breakpoint
ALTER TABLE "org_setting" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "payroll_run" ADD COLUMN "organization_id" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "payroll_run" ALTER COLUMN "organization_id" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_org_user_idx" ON "member" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE INDEX "member_user_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_idx" ON "organization" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "holiday" ADD CONSTRAINT "holiday_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leave_type" ADD CONSTRAINT "leave_type_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_setting" ADD CONSTRAINT "org_setting_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll_run" ADD CONSTRAINT "payroll_run_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "employee_org_idx" ON "employee" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_code_idx" ON "employee" USING btree ("organization_id","employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_user_idx" ON "employee" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "holiday_date_idx" ON "holiday" USING btree ("organization_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "leave_type_code_idx" ON "leave_type" USING btree ("organization_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_user_dedupe_idx" ON "notification" USING btree ("user_id","organization_id","dedupe_key");--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_run_month_idx" ON "payroll_run" USING btree ("organization_id","month");--> statement-breakpoint
-- Existing accounts linked to an employee become members of company 1 (HR if they were HR).
INSERT INTO "member" ("organization_id", "user_id", "role")
SELECT 1, e."user_id", CASE WHEN u."role" = 'admin' THEN 'hr'::"member_role" ELSE 'employee'::"member_role" END
FROM "employee" e JOIN "user" u ON u."id" = e."user_id"
WHERE e."user_id" IS NOT NULL;