ALTER TABLE "classes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "courses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "departments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "faculties" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "staff" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "students" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "teaching_assignments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "enrolments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "score_upload_rows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "score_uploads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "score_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "scores" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "aggregates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "gpa_records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "llm_insights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "notifications_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "classes_select" ON "classes" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "classes_admin_insert" ON "classes" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "classes_admin_update" ON "classes" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "classes_admin_delete" ON "classes" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_select" ON "courses" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "courses_admin_insert" ON "courses" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_admin_update" ON "courses" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "courses_admin_delete" ON "courses" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_select" ON "departments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "departments_admin_insert" ON "departments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_admin_update" ON "departments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "departments_admin_delete" ON "departments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "faculties_select" ON "faculties" AS PERMISSIVE FOR SELECT TO "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "faculties_admin_insert" ON "faculties" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "faculties_admin_update" ON "faculties" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "faculties_admin_delete" ON "faculties" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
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
CREATE POLICY "teaching_assignments_self_select" ON "teaching_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("teaching_assignments"."staff_id" = app.current_staff_id());--> statement-breakpoint
CREATE POLICY "teaching_assignments_admin_select" ON "teaching_assignments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "teaching_assignments_admin_insert" ON "teaching_assignments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "teaching_assignments_admin_update" ON "teaching_assignments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "teaching_assignments_admin_delete" ON "teaching_assignments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_self_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("enrolments"."student_id" = app.current_student_id());--> statement-breakpoint
CREATE POLICY "enrolments_lecturer_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.caller_teaches("enrolments"."course_id"));--> statement-breakpoint
CREATE POLICY "enrolments_hod_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("enrolments"."course_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "enrolments_admin_select" ON "enrolments" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_insert" ON "enrolments" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_update" ON "enrolments" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "enrolments_admin_delete" ON "enrolments" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "score_upload_rows_owner_select" ON "score_upload_rows" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("score_upload_rows"."upload_id" in (select u.id from score_uploads u where u.lecturer_id = app.current_staff_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_upload_rows_owner_insert" ON "score_upload_rows" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("score_upload_rows"."upload_id" in (select u.id from score_uploads u where u.lecturer_id = app.current_staff_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_upload_rows_owner_update" ON "score_upload_rows" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("score_upload_rows"."upload_id" in (select u.id from score_uploads u where u.lecturer_id = app.current_staff_id()) or app.is_admin())) WITH CHECK (("score_upload_rows"."upload_id" in (select u.id from score_uploads u where u.lecturer_id = app.current_staff_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_upload_rows_owner_delete" ON "score_upload_rows" AS PERMISSIVE FOR DELETE TO "authenticated" USING (("score_upload_rows"."upload_id" in (select u.id from score_uploads u where u.lecturer_id = app.current_staff_id()) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_uploads_owner_select" ON "score_uploads" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("score_uploads"."lecturer_id" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_uploads_owner_insert" ON "score_uploads" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("score_uploads"."lecturer_id" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_uploads_owner_update" ON "score_uploads" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("score_uploads"."lecturer_id" = app.current_staff_id() or app.is_admin())) WITH CHECK (("score_uploads"."lecturer_id" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_uploads_owner_delete" ON "score_uploads" AS PERMISSIVE FOR DELETE TO "authenticated" USING (("score_uploads"."lecturer_id" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "score_audit_editor_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("score_audit_log"."edited_by" = app.current_staff_id());--> statement-breakpoint
CREATE POLICY "score_audit_hod_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("score_audit_log"."score_id" in (select s.id from scores s join enrolments e on e.id = s.enrolment_id join courses c on c.id = e.course_id where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "score_audit_admin_select" ON "score_audit_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "score_audit_insert" ON "score_audit_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("score_audit_log"."edited_by" = app.current_staff_id() or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_student_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e where e.student_id = app.current_student_id()));--> statement-breakpoint
CREATE POLICY "scores_lecturer_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_teaches(e.course_id)));--> statement-breakpoint
CREATE POLICY "scores_hod_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("scores"."enrolment_id" in (select e.id from enrolments e join courses c on c.id = e.course_id where c.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "scores_admin_select" ON "scores" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "scores_write_insert" ON "scores" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_teaches(e.course_id)) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_write_update" ON "scores" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_teaches(e.course_id)) or app.is_admin())) WITH CHECK (("scores"."enrolment_id" in (select e.id from enrolments e where app.caller_teaches(e.course_id)) or app.is_admin()));--> statement-breakpoint
CREATE POLICY "scores_admin_delete" ON "scores" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "aggregates_lecturer_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("aggregates"."scope_type" = 'course' and app.caller_teaches("aggregates"."scope_id")));--> statement-breakpoint
CREATE POLICY "aggregates_hod_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((
    ("aggregates"."scope_type" = 'department' and "aggregates"."scope_id" = app.current_hod_dept())
    or ("aggregates"."scope_type" = 'faculty' and "aggregates"."scope_id" = (select d.faculty_id from departments d where d.id = app.current_hod_dept()))
    or ("aggregates"."scope_type" = 'course' and "aggregates"."scope_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()))
    or ("aggregates"."scope_type" = 'class' and "aggregates"."scope_id" in (select cl.id from classes cl where cl.department_id = app.current_hod_dept()))
  ));--> statement-breakpoint
CREATE POLICY "aggregates_admin_select" ON "aggregates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "gpa_records_self_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("gpa_records"."student_id" = app.current_student_id());--> statement-breakpoint
CREATE POLICY "gpa_records_hod_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING ("gpa_records"."student_id" in (select s.id from students s where s.department_id = app.current_hod_dept()));--> statement-breakpoint
CREATE POLICY "gpa_records_admin_select" ON "gpa_records" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "llm_insights_student_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("llm_insights"."scope_type" = 'student' and "llm_insights"."scope_id" = app.current_student_id()));--> statement-breakpoint
CREATE POLICY "llm_insights_lecturer_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (("llm_insights"."scope_type" = 'course' and app.caller_teaches("llm_insights"."scope_id")));--> statement-breakpoint
CREATE POLICY "llm_insights_hod_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING ((
    ("llm_insights"."scope_type" = 'department' and "llm_insights"."scope_id" = app.current_hod_dept())
    or ("llm_insights"."scope_type" = 'faculty' and "llm_insights"."scope_id" = (select d.faculty_id from departments d where d.id = app.current_hod_dept()))
    or ("llm_insights"."scope_type" = 'course' and "llm_insights"."scope_id" in (select c.id from courses c where c.department_id = app.current_hod_dept()))
    or ("llm_insights"."scope_type" = 'class' and "llm_insights"."scope_id" in (select cl.id from classes cl where cl.department_id = app.current_hod_dept()))
  ));--> statement-breakpoint
CREATE POLICY "llm_insights_admin_select" ON "llm_insights" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_select" ON "notifications_log" AS PERMISSIVE FOR SELECT TO "authenticated" USING (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_insert" ON "notifications_log" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_update" ON "notifications_log" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (app.is_admin()) WITH CHECK (app.is_admin());--> statement-breakpoint
CREATE POLICY "notifications_log_admin_delete" ON "notifications_log" AS PERMISSIVE FOR DELETE TO "authenticated" USING (app.is_admin());