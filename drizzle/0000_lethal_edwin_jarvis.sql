CREATE TYPE "public"."classification" AS ENUM('first_class', 'second_class_upper', 'second_class_lower', 'third_class', 'pass', 'fail');--> statement-breakpoint
CREATE TYPE "public"."match_status" AS ENUM('matched', 'ambiguous', 'unmatched');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('email');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('queued', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('result_release', 'at_risk');--> statement-breakpoint
CREATE TYPE "public"."scope_type" AS ENUM('student', 'course', 'cohort', 'department', 'college', 'university');--> statement-breakpoint
CREATE TYPE "public"."score_status" AS ENUM('draft', 'validated', 'published');--> statement-breakpoint
CREATE TYPE "public"."semester" AS ENUM('first', 'second');--> statement-breakpoint
CREATE TYPE "public"."staff_subrole" AS ENUM('lecturer', 'hod');--> statement-breakpoint
CREATE TYPE "public"."upload_phase" AS ENUM('identity', 'scores');--> statement-breakpoint
CREATE TYPE "public"."upload_status" AS ENUM('parsed', 'reviewed', 'committed', 'rejected');--> statement-breakpoint
CREATE TABLE "cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"department_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"session" varchar(9) NOT NULL,
	CONSTRAINT "cohorts_dept_level_session_unique" UNIQUE("department_id","level","session")
);
--> statement-breakpoint
ALTER TABLE "cohorts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "college_department_config" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"department_id" uuid NOT NULL,
	"sheet_prefixes" text[] NOT NULL,
	"matric_codes" text[] NOT NULL,
	"dept_aliases" text[] NOT NULL,
	CONSTRAINT "college_department_config_department_id_unique" UNIQUE("department_id")
);
--> statement-breakpoint
ALTER TABLE "college_department_config" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "colleges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(10) NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "colleges_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "colleges" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"code" varchar(10) NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "departments_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "college_officers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"college_id" uuid NOT NULL,
	CONSTRAINT "college_officers_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
ALTER TABLE "college_officers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text NOT NULL,
	"department_id" uuid NOT NULL,
	"subrole" "staff_subrole" DEFAULT 'lecturer' NOT NULL,
	CONSTRAINT "staff_clerk_user_id_unique" UNIQUE("clerk_user_id")
);
--> statement-breakpoint
ALTER TABLE "staff" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clerk_user_id" text,
	"matric_no" varchar(32) NOT NULL,
	"name" text NOT NULL,
	"level" integer NOT NULL,
	"department_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"email" text,
	"guardian_email" text,
	CONSTRAINT "students_clerk_user_id_unique" UNIQUE("clerk_user_id"),
	CONSTRAINT "students_matric_no_unique" UNIQUE("matric_no"),
	CONSTRAINT "students_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "students" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "course_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	CONSTRAINT "course_assignments_unique" UNIQUE("course_id","staff_id","session","semester")
);
--> statement-breakpoint
ALTER TABLE "course_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "enrolments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	CONSTRAINT "enrolments_unique" UNIQUE("student_id","course_id","session","semester")
);
--> statement-breakpoint
ALTER TABLE "enrolments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "upload_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"upload_id" uuid NOT NULL,
	"sheet_name" text NOT NULL,
	"row_index" integer NOT NULL,
	"raw_data" jsonb NOT NULL,
	"issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"matched_student_id" uuid,
	"match_status" "match_status" DEFAULT 'unmatched' NOT NULL,
	"suggested_correction" jsonb,
	"resolved" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "upload_rows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "workbook_uploads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"college_id" uuid NOT NULL,
	"uploaded_by" text NOT NULL,
	"session" varchar(9) NOT NULL,
	"semester" "semester" NOT NULL,
	"phase" "upload_phase" NOT NULL,
	"course_id" uuid,
	"file_name" text NOT NULL,
	"sheet_summary" jsonb,
	"status" "upload_status" DEFAULT 'parsed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workbook_uploads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "score_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"att_score" numeric(5, 2),
	"ca_score" numeric(5, 2),
	"exam_score" numeric(5, 2),
	"total_score" numeric(5, 2),
	"grade" varchar(2),
	"entered_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_upload_id" uuid,
	"status" "score_status" DEFAULT 'draft' NOT NULL,
	CONSTRAINT "scores_enrolment_unique" UNIQUE("enrolment_id")
);
--> statement-breakpoint
ALTER TABLE "scores" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "aggregates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "gpa_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "llm_insights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notifications_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" text NOT NULL,
	"type" "notification_type" NOT NULL,
	"channel" "notification_channel" DEFAULT 'email' NOT NULL,
	"status" "notification_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_clerk_user_id" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text,
	"target_id" text,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cohorts" ADD CONSTRAINT "cohorts_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "college_department_config" ADD CONSTRAINT "college_department_config_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "college_officers" ADD CONSTRAINT "college_officers_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohorts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_assignments" ADD CONSTRAINT "course_assignments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_assignments" ADD CONSTRAINT "course_assignments_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrolments" ADD CONSTRAINT "enrolments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_rows" ADD CONSTRAINT "upload_rows_upload_id_workbook_uploads_id_fk" FOREIGN KEY ("upload_id") REFERENCES "public"."workbook_uploads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "upload_rows" ADD CONSTRAINT "upload_rows_matched_student_id_students_id_fk" FOREIGN KEY ("matched_student_id") REFERENCES "public"."students"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbook_uploads" ADD CONSTRAINT "workbook_uploads_college_id_colleges_id_fk" FOREIGN KEY ("college_id") REFERENCES "public"."colleges"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbook_uploads" ADD CONSTRAINT "workbook_uploads_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_audit_log" ADD CONSTRAINT "score_audit_log_score_id_scores_id_fk" FOREIGN KEY ("score_id") REFERENCES "public"."scores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "score_audit_log" ADD CONSTRAINT "score_audit_log_edited_by_staff_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_entered_by_staff_id_fk" FOREIGN KEY ("entered_by") REFERENCES "public"."staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_source_upload_id_workbook_uploads_id_fk" FOREIGN KEY ("source_upload_id") REFERENCES "public"."workbook_uploads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gpa_records" ADD CONSTRAINT "gpa_records_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE POLICY "cohorts_select" ON "cohorts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "cohorts_admin_insert" ON "cohorts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "cohorts_admin_update" ON "cohorts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "cohorts_admin_delete" ON "cohorts" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_department_config_select" ON "college_department_config" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "college_department_config_admin_insert" ON "college_department_config" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_department_config_admin_update" ON "college_department_config" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_department_config_admin_delete" ON "college_department_config" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "colleges_select" ON "colleges" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "colleges_admin_insert" ON "colleges" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "colleges_admin_update" ON "colleges" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "colleges_admin_delete" ON "colleges" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_select" ON "courses" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "courses_admin_insert" ON "courses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_admin_update" ON "courses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_admin_delete" ON "courses" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_select" ON "departments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "departments_admin_insert" ON "departments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_admin_update" ON "departments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_admin_delete" ON "departments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_officers_self_select" ON "college_officers" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("college_officers"."clerk_user_id" = auth.user_id());--> statement-breakpoint
CREATE POLICY "college_officers_admin_select" ON "college_officers" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_officers_admin_insert" ON "college_officers" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_officers_admin_update" ON "college_officers" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "college_officers_admin_delete" ON "college_officers" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "staff_self_select" ON "staff" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("staff"."clerk_user_id" = auth.user_id());--> statement-breakpoint
CREATE POLICY "staff_hod_dept_select" ON "staff" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("staff"."department_id" = app.current_hod_dept());--> statement-breakpoint
CREATE POLICY "staff_admin_select" ON "staff" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "staff_admin_insert" ON "staff" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "staff_admin_update" ON "staff" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "staff_admin_delete" ON "staff" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "students_self_select" ON "students" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("students"."clerk_user_id" = auth.user_id());--> statement-breakpoint
CREATE POLICY "students_dept_staff_select" ON "students" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("students"."department_id" = app.current_staff_dept());--> statement-breakpoint
CREATE POLICY "students_admin_select" ON "students" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "students_admin_insert" ON "students" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "students_admin_update" ON "students" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "students_admin_delete" ON "students" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "course_assignments_self_select" ON "course_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("course_assignments"."staff_id" = app.current_staff_id());--> statement-breakpoint
CREATE POLICY "course_assignments_hod_select" ON "course_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("course_assignments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "course_assignments_admin_select" ON "course_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "course_assignments_hod_insert" ON "course_assignments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("course_assignments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "course_assignments_hod_update" ON "course_assignments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("course_assignments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()) or app.is_admin())) WITH CHECK (("course_assignments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "course_assignments_hod_delete" ON "course_assignments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (("course_assignments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "enrolments_self_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("enrolments"."student_id" = app.current_student_id());--> statement-breakpoint
CREATE POLICY "enrolments_lecturer_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.caller_assigned("enrolments"."course_id"));--> statement-breakpoint
CREATE POLICY "enrolments_hod_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("enrolments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "enrolments_admin_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_insert" ON "enrolments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_update" ON "enrolments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_delete" ON "enrolments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "upload_rows_select" ON "upload_rows" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("upload_rows"."upload_id" in (select u.id from workbook_uploads u where u.uploaded_by = auth.user_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "upload_rows_owner_insert" ON "upload_rows" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("upload_rows"."upload_id" in (select u.id from workbook_uploads u where u.uploaded_by = auth.user_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "upload_rows_owner_update" ON "upload_rows" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("upload_rows"."upload_id" in (select u.id from workbook_uploads u where u.uploaded_by = auth.user_id()) or app.is_admin())) WITH CHECK (("upload_rows"."upload_id" in (select u.id from workbook_uploads u where u.uploaded_by = auth.user_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "upload_rows_owner_delete" ON "upload_rows" AS PERMISSIVE FOR DELETE TO "authenticated" USING (("upload_rows"."upload_id" in (select u.id from workbook_uploads u where u.uploaded_by = auth.user_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "workbook_uploads_select" ON "workbook_uploads" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("workbook_uploads"."uploaded_by" = auth.user_id() or (app.is_admin() and (app.officer_college() is null or app.officer_college() = "workbook_uploads"."college_id"))));--> statement-breakpoint
CREATE POLICY "workbook_uploads_owner_insert" ON "workbook_uploads" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("workbook_uploads"."uploaded_by" = auth.user_id() or (app.is_admin() and (app.officer_college() is null or app.officer_college() = "workbook_uploads"."college_id"))));--> statement-breakpoint
CREATE POLICY "workbook_uploads_owner_update" ON "workbook_uploads" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("workbook_uploads"."uploaded_by" = auth.user_id() or (app.is_admin() and (app.officer_college() is null or app.officer_college() = "workbook_uploads"."college_id")))) WITH CHECK (("workbook_uploads"."uploaded_by" = auth.user_id() or (app.is_admin() and (app.officer_college() is null or app.officer_college() = "workbook_uploads"."college_id"))));--> statement-breakpoint
CREATE POLICY "workbook_uploads_owner_delete" ON "workbook_uploads" AS PERMISSIVE FOR DELETE TO "authenticated" USING (("workbook_uploads"."uploaded_by" = auth.user_id() or (app.is_admin() and (app.officer_college() is null or app.officer_college() = "workbook_uploads"."college_id"))));--> statement-breakpoint
CREATE POLICY "score_audit_editor_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("score_audit_log"."edited_by" = app.current_staff_id());--> statement-breakpoint
CREATE POLICY "score_audit_hod_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("score_audit_log"."score_id" in (select s.id from scores s join enrolments e on e.id = s.enrolment_id join courses c on c.id = e.course_id where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "score_audit_admin_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "score_audit_insert" ON "score_audit_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("score_audit_log"."edited_by" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_student_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e where e.student_id = app.current_student_id()));--> statement-breakpoint
CREATE POLICY "scores_lecturer_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_assigned(e.course_id)));--> statement-breakpoint
CREATE POLICY "scores_hod_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e join courses c on c.id = e.course_id where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "scores_admin_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "scores_write_insert" ON "scores" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_assigned(e.course_id)) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_write_update" ON "scores" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_assigned(e.course_id)) or app.is_admin())) WITH CHECK (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_assigned(e.course_id)) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_admin_delete" ON "scores" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "aggregates_lecturer_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("aggregates"."scope_type" = 'course' and app.caller_assigned("aggregates"."scope_id")));--> statement-breakpoint
CREATE POLICY "aggregates_hod_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((
    ("aggregates"."scope_type" = 'department' and "aggregates"."scope_id" = app.current_hod_dept())
    or ("aggregates"."scope_type" = 'course' and "aggregates"."scope_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()))
    or ("aggregates"."scope_type" = 'cohort' and "aggregates"."scope_id" in (select ch.id from cohorts ch where ch.department_id = app.current_hod_dept()))
  ));--> statement-breakpoint
CREATE POLICY "aggregates_admin_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "gpa_records_self_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("gpa_records"."student_id" = app.current_student_id());--> statement-breakpoint
CREATE POLICY "gpa_records_hod_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("gpa_records"."student_id" in (select s.id from students s where s.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "gpa_records_admin_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "llm_insights_student_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("llm_insights"."scope_type" = 'student' and "llm_insights"."scope_id" = app.current_student_id()));--> statement-breakpoint
CREATE POLICY "llm_insights_lecturer_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("llm_insights"."scope_type" = 'course' and app.caller_assigned("llm_insights"."scope_id")));--> statement-breakpoint
CREATE POLICY "llm_insights_hod_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((
    ("llm_insights"."scope_type" = 'department' and "llm_insights"."scope_id" = app.current_hod_dept())
    or ("llm_insights"."scope_type" = 'course' and "llm_insights"."scope_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()))
    or ("llm_insights"."scope_type" = 'cohort' and "llm_insights"."scope_id" in (select ch.id from cohorts ch where ch.department_id = app.current_hod_dept()))
  ));--> statement-breakpoint
CREATE POLICY "llm_insights_admin_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_select" ON "notifications_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_insert" ON "notifications_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_update" ON "notifications_log" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_delete" ON "notifications_log" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_select" ON "audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_insert" ON "audit_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_update" ON "audit_log" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "audit_log_admin_delete" ON "audit_log" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());