ALTER TABLE "loan" ADD COLUMN "kind" text DEFAULT 'loan' NOT NULL;--> statement-breakpoint
ALTER TABLE "loan" ADD COLUMN "percent" smallint;--> statement-breakpoint
ALTER TABLE "org_setting" ADD COLUMN "advance_max_percent" smallint DEFAULT 50 NOT NULL;