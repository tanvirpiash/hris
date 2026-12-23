CREATE TYPE "public"."loan_status" AS ENUM('pending', 'active', 'rejected', 'cancelled', 'repaid');--> statement-breakpoint
CREATE TABLE "loan" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"installments" smallint NOT NULL,
	"installment_amount" integer NOT NULL,
	"reason" text NOT NULL,
	"status" "loan_status" DEFAULT 'pending' NOT NULL,
	"start_month" text,
	"decided_by_id" integer,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"repaid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loan_repayment" (
	"id" serial PRIMARY KEY NOT NULL,
	"loan_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"source" text NOT NULL,
	"month" text,
	"payslip_id" integer,
	"note" text,
	"recorded_by_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "loan_max_multiple" real DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "loan_max_installments" smallint DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan" ADD CONSTRAINT "loan_decided_by_id_employee_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_loan_id_loan_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_payslip_id_payslip_id_fk" FOREIGN KEY ("payslip_id") REFERENCES "public"."payslip"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_recorded_by_id_employee_id_fk" FOREIGN KEY ("recorded_by_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "loan_employee_status_idx" ON "loan" USING btree ("employee_id","status");--> statement-breakpoint
CREATE INDEX "loan_status_idx" ON "loan" USING btree ("status");--> statement-breakpoint
CREATE INDEX "loan_repayment_loan_idx" ON "loan_repayment" USING btree ("loan_id");