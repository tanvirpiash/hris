CREATE TYPE "public"."activity_category" AS ENUM('sports', 'community_service', 'employment', 'arts', 'hobbies', 'talents', 'social_activities', 'other');--> statement-breakpoint
CREATE TYPE "public"."address_kind" AS ENUM('present', 'permanent');--> statement-breakpoint
CREATE TYPE "public"."blood_group" AS ENUM('a_pos', 'a_neg', 'b_pos', 'b_neg', 'ab_pos', 'ab_neg', 'o_pos', 'o_neg');--> statement-breakpoint
CREATE TYPE "public"."contact_type" AS ENUM('personal', 'corporate');--> statement-breakpoint
CREATE TYPE "public"."country" AS ENUM('bangladesh', 'india', 'united_kingdom', 'united_states', 'other');--> statement-breakpoint
CREATE TYPE "public"."degree" AS ENUM('ssc', 'hsc', 'diploma', 'bsc', 'ba', 'bcom', 'bba', 'msc', 'ma', 'mba', 'phd');--> statement-breakpoint
CREATE TYPE "public"."department" AS ENUM('engineering', 'product', 'human_resources', 'sales', 'customer_support', 'finance', 'operations', 'marketing');--> statement-breakpoint
CREATE TYPE "public"."dependent_relation" AS ENUM('spouse', 'son', 'daughter', 'parent');--> statement-breakpoint
CREATE TYPE "public"."division" AS ENUM('barishal', 'chattogram', 'dhaka', 'khulna', 'mymensingh', 'rajshahi', 'rangpur', 'sylhet');--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('nid', 'passport', 'driving_license', 'certificate', 'cv', 'contract', 'other');--> statement-breakpoint
CREATE TYPE "public"."employee_status" AS ENUM('active', 'on_leave', 'resigned');--> statement-breakpoint
CREATE TYPE "public"."employment_type" AS ENUM('full_time', 'contractual', 'intern');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('male', 'female', 'other');--> statement-breakpoint
CREATE TYPE "public"."marital_status" AS ENUM('married', 'unmarried', 'other');--> statement-breakpoint
CREATE TYPE "public"."nominee_relation" AS ENUM('spouse', 'mother', 'father', 'son', 'daughter', 'sibling');--> statement-breakpoint
CREATE TYPE "public"."religion" AS ENUM('islam', 'hinduism', 'christianity', 'buddhism', 'other');--> statement-breakpoint
CREATE TYPE "public"."result" AS ENUM('first_division', 'second_division', 'third_division', 'gpa');--> statement-breakpoint
CREATE TYPE "public"."work_location" AS ENUM('dhaka', 'chattogram', 'sylhet', 'rajshahi', 'khulna', 'remote');--> statement-breakpoint
CREATE TABLE "academic_qualification" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"degree" "degree" NOT NULL,
	"institution" text NOT NULL,
	"board_or_university" text NOT NULL,
	"major" text,
	"result" "result" NOT NULL,
	"cgpa" real,
	"passing_year" smallint NOT NULL,
	"duration_years" smallint,
	"attachment_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"type" "contact_type" NOT NULL,
	"number" text NOT NULL,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dependent" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"name" text NOT NULL,
	"date_of_birth" date,
	"gender" "gender" NOT NULL,
	"relation" "dependent_relation" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"type" "document_type" NOT NULL,
	"title" text NOT NULL,
	"file_key" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "emergency_contact" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"name" text NOT NULL,
	"relation" text NOT NULL,
	"number" text NOT NULL,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text,
	"employee_code" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"photo_key" text,
	"status" "employee_status" DEFAULT 'active' NOT NULL,
	"designation" text NOT NULL,
	"department" "department" NOT NULL,
	"section" text,
	"work_location" "work_location" NOT NULL,
	"employment_type" "employment_type" DEFAULT 'full_time' NOT NULL,
	"joining_date" date NOT NULL,
	"id_card_number" text,
	"manager_id" integer,
	"official_email" text NOT NULL,
	"phone" text,
	"linkedin_url" text,
	"facebook_url" text,
	"website_url" text,
	"date_of_birth" date,
	"gender" "gender",
	"religion" "religion",
	"blood_group" "blood_group",
	"identification_mark" text,
	"nid" text,
	"tin" text,
	"passport_number" text,
	"driving_license_number" text,
	"fathers_name" text,
	"mothers_name" text,
	"marital_status" "marital_status",
	"spouse_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employee_address" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"kind" "address_kind" NOT NULL,
	"address" text NOT NULL,
	"division" "division",
	"district" text,
	"postal_code" text,
	"country" "country" DEFAULT 'bangladesh' NOT NULL,
	"contact_person_name" text,
	"contact_number" text,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "employment_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"organization" text NOT NULL,
	"organization_address" text NOT NULL,
	"designation" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"description" text,
	"last_gross_salary" integer,
	"attachment_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "extracurricular" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"category" "activity_category" NOT NULL,
	"activity" text NOT NULL,
	"details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nominee" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"name" text NOT NULL,
	"relation" "nominee_relation" NOT NULL,
	"proportion" smallint NOT NULL,
	"address" text,
	"phone" text,
	"nid_or_birth_certificate" text,
	"photo_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"name" text NOT NULL,
	"organization" text NOT NULL,
	"designation" text,
	"number" text,
	"email" text,
	"nid" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training" (
	"id" serial PRIMARY KEY NOT NULL,
	"employee_id" integer NOT NULL,
	"title" text NOT NULL,
	"duration_hours" smallint NOT NULL,
	"content" text NOT NULL,
	"fee" integer,
	"institution" text,
	"institution_address" text,
	"certificate_achieved" boolean DEFAULT false NOT NULL,
	"funded_by" text,
	"start_date" date,
	"end_date" date,
	"attachment_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"username" text,
	"display_username" text,
	"role" text DEFAULT 'user',
	"banned" boolean DEFAULT false,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	CONSTRAINT "user_email_unique" UNIQUE("email"),
	CONSTRAINT "user_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_qualification" ADD CONSTRAINT "academic_qualification_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact" ADD CONSTRAINT "contact_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dependent" ADD CONSTRAINT "dependent_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document" ADD CONSTRAINT "document_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergency_contact" ADD CONSTRAINT "emergency_contact_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee" ADD CONSTRAINT "employee_manager_id_employee_id_fk" FOREIGN KEY ("manager_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employee_address" ADD CONSTRAINT "employee_address_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employment_history" ADD CONSTRAINT "employment_history_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracurricular" ADD CONSTRAINT "extracurricular_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nominee" ADD CONSTRAINT "nominee_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference" ADD CONSTRAINT "reference_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training" ADD CONSTRAINT "training_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "academic_employee_idx" ON "academic_qualification" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "contact_employee_idx" ON "contact" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "dependent_employee_idx" ON "dependent" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "document_employee_idx" ON "document" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "emergency_contact_employee_idx" ON "emergency_contact" USING btree ("employee_id");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_code_idx" ON "employee" USING btree ("employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_user_idx" ON "employee" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "employee_department_idx" ON "employee" USING btree ("department");--> statement-breakpoint
CREATE INDEX "employee_manager_idx" ON "employee" USING btree ("manager_id");--> statement-breakpoint
CREATE UNIQUE INDEX "employee_address_kind_idx" ON "employee_address" USING btree ("employee_id","kind");--> statement-breakpoint
CREATE INDEX "employment_employee_idx" ON "employment_history" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "extracurricular_employee_idx" ON "extracurricular" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "nominee_employee_idx" ON "nominee" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "reference_employee_idx" ON "reference" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "training_employee_idx" ON "training" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");