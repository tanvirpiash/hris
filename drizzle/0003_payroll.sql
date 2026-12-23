CREATE TYPE "public"."payroll_status" AS ENUM('draft', 'finalized');--> statement-breakpoint
CREATE TABLE "payroll_run" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"status" "payroll_status" DEFAULT 'draft' NOT NULL,
	"finalized_at" timestamp with time zone,
	"finalized_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payslip" (
	"id" serial PRIMARY KEY NOT NULL,
	"run_id" integer NOT NULL,
	"employee_id" integer NOT NULL,
	"employee_code" text NOT NULL,
	"name" text NOT NULL,
	"designation" text NOT NULL,
	"department" "department" NOT NULL,
	"calendar_days" smallint NOT NULL,
	"employed_days" smallint NOT NULL,
	"working_days" smallint NOT NULL,
	"present_days" smallint NOT NULL,
	"unpaid_leave_days" real NOT NULL,
	"absent_days" smallint NOT NULL,
	"late_count" smallint NOT NULL,
	"day_rate" integer NOT NULL,
	"earnings" jsonb NOT NULL,
	"deductions" jsonb NOT NULL,
	"bonus" integer DEFAULT 0 NOT NULL,
	"other_deduction" integer DEFAULT 0 NOT NULL,
	"adjustment_note" text,
	"gross" integer NOT NULL,
	"total_deductions" integer NOT NULL,
	"net" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "salary_structure" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"effective_from" date NOT NULL,
	"basic" integer NOT NULL,
	"house_rent" integer DEFAULT 0 NOT NULL,
	"medical" integer DEFAULT 0 NOT NULL,
	"conveyance" integer DEFAULT 0 NOT NULL,
	"other_allowance" integer DEFAULT 0 NOT NULL,
	"monthly_tax" integer DEFAULT 0 NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "payroll_lates_per_day" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "payroll_deduct_absence" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "payroll_pf_percent" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "payroll_day_basis" text DEFAULT 'calendar' NOT NULL;--> statement-breakpoint
ALTER TABLE "payroll_run" ADD CONSTRAINT "payroll_run_finalized_by_id_employee_id_fk" FOREIGN KEY ("finalized_by_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslip" ADD CONSTRAINT "payslip_run_id_payroll_run_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."payroll_run"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payslip" ADD CONSTRAINT "payslip_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salary_structure" ADD CONSTRAINT "salary_structure_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_run_month_idx" ON "payroll_run" USING btree ("month");--> statement-breakpoint
CREATE UNIQUE INDEX "payslip_run_employee_idx" ON "payslip" USING btree ("run_id","employee_id");--> statement-breakpoint
CREATE INDEX "payslip_employee_idx" ON "payslip" USING btree ("employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "salary_employee_from_idx" ON "salary_structure" USING btree ("employee_id","effective_from");