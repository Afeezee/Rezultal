CREATE TYPE "public"."classification" AS ENUM('first_class', 'second_class_upper', 'second_class_lower', 'third_class', 'pass', 'fail');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('matched', 'ambiguous', 'unmatched');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('email');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('queued', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('result_release', 'at_risk');--> statement-breakpoint
CREATE TYPE "public"."scope_type" AS ENUM('student', 'course', 'class', 'department', 'faculty');--> statement-breakpoint
CREATE TYPE "public"."score_status" AS ENUM('draft', 'validated', 'published');--> statement-breakpoint
CREATE TYPE "public"."semester" AS ENUM('first', 'second');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('lecturer', 'hod');--> statement-breakpoint
CREATE TYPE "public"."upload_status" AS ENUM('parsed', 'mapped', 'reviewed', 'committed', 'rejected');--> statement-breakpoint
CREATE TABLE "classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"department_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"entry_year" integer NOT NULL,
	CONSTRAINT "classes_dept_level_entry_unique" UNIQUE("department_id","level","entry_year")
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"department_id" uuid NOT NULL,
	"code" varchar(20) NOT NULL,
	"title" text NOT NULL,
	"credit_units" integer NOT NULL,
	"level" integer NOT NULL,
	"semester" "semester" NOT NULL,
	CONSTRAINT "courses_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"faculty_id" uuid NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faculties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "faculties_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"department_id" uuid NOT NULL,
	"role" "staff_role" DEFAULT 'lecturer' NOT NULL,
	CONSTRAINT "staff_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"matric_no" varchar(32) NOT NULL,
	"class_id" uuid NOT NULL,
	"department_id" uuid NOT NULL,
	"parent_email" text,
	CONSTRAINT "students_clerk_user_id_unique" UNIQUE("clerk_user_id"),
	CONSTRAINT "students_matric_no_unique" UNIQUE("matric_no")
);
--> statement-breakpoint
CREATE TABLE "teaching_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	CONSTRAINT "teaching_assignments_unique" UNIQUE("staff_id","course_id","session","semester")
);
--> statement-breakpoint
CREATE TABLE "enrolments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	CONSTRAINT "enrolments_unique" UNIQUE("student_id","course_id","session","semester")
);
--> statement-breakpoint
CREATE TABLE "score_upload_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"upload_id" uuid NOT NULL,
	"row_index" integer NOT NULL,
	"raw_data" jsonb NOT NULL,
	"matched_student_id" uuid,
	"match_status" "match_status" DEFAULT 'unmatched' NOT NULL,
	"resolved_score_id" uuid
);
--> statement-breakpoint
CREATE TABLE "score_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecturer_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	"file_name" text NOT NULL,
	"original_headers" jsonb,
	"column_mapping" jsonb,
	"status" "upload_status" DEFAULT 'parsed' NOT NULL,
	"error_log" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "score_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"score_id" uuid NOT NULL,
	"edited_by" uuid NOT NULL,
	"old_value" jsonb,
	"new_value" jsonb,
	"edited_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"ca_score" numeric(5, 2),
	"exam_score" numeric(5, 2),
	"total_score" numeric(5, 2),
	"grade" varchar(2),
	"entered_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_upload_id" uuid,
	"status" "score_status" DEFAULT 'draft' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aggregates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_type" "scope_type" NOT NULL,
	"scope_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	"mean_score" numeric(5, 2),
	"pass_rate" numeric(5, 2),
	"grade_distribution" jsonb,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aggregates_unique" UNIQUE("scope_type","scope_id","session","semester")
);
--> statement-breakpoint
CREATE TABLE "gpa_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	"gpa" numeric(3, 2) NOT NULL,
	"cgpa" numeric(3, 2) NOT NULL,
	"classification" "classification" NOT NULL,
	CONSTRAINT "gpa_records_unique" UNIQUE("student_id","session","semester")
);
--> statement-breakpoint
CREATE TABLE "llm_insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope_type" "scope_type" NOT NULL,
	"scope_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	"insight_text" text NOT NULL,
	"model_used" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stale" boolean DEFAULT false NOT NULL,
	CONSTRAINT "llm_insights_unique" UNIQUE("scope_type","scope_id","session","semester")
);
--> statement-breakpoint
CREATE TABLE "notifications_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" text NOT NULL,
	"type" "notification_type" NOT NULL,
	"channel" "notification_channel" DEFAULT 'email' NOT NULL,
	"status" "notification_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "classes" ADD CONSTRAINT "classes_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_faculties_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_class_id_classes_id_fk" FOREIGN KEY ("class_id") REFERENCES "public"."classes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_upload_rows" ADD CONSTRAINT "score_upload_rows_upload_id_score_uploads_id_fk" FOREIGN KEY ("upload_id") REFERENCES "public"."score_uploads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_upload_rows" ADD CONSTRAINT "score_upload_rows_matched_student_id_students_id_fk" FOREIGN KEY ("matched_student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_upload_rows" ADD CONSTRAINT "score_upload_rows_resolved_score_id_scores_id_fk" FOREIGN KEY ("resolved_score_id") REFERENCES "public"."scores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_uploads" ADD CONSTRAINT "score_uploads_lecturer_id_staff_id_fk" FOREIGN KEY ("lecturer_id") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_uploads" ADD CONSTRAINT "score_uploads_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_audit_log" ADD CONSTRAINT "score_audit_log_score_id_scores_id_fk" FOREIGN KEY ("score_id") REFERENCES "public"."scores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_audit_log" ADD CONSTRAINT "score_audit_log_edited_by_staff_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_entered_by_staff_id_fk" FOREIGN KEY ("entered_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_source_upload_id_score_uploads_id_fk" FOREIGN KEY ("source_upload_id") REFERENCES "public"."score_uploads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gpa_records" ADD CONSTRAINT "gpa_records_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;