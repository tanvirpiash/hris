ALTER TABLE "loan" ADD COLUMN "interest_rate" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loan" ADD COLUMN "interest" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loan" ADD COLUMN "rescheduled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loan" ADD COLUMN "reschedule_note" text;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "loan_interest_percent" real DEFAULT 0 NOT NULL;