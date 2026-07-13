import { pgEnum } from "drizzle-orm/pg-core";

// Academic semester within a session (e.g. session "2024/2025").
export const semesterEnum = pgEnum("semester", ["first", "second"]);

// staff.subrole — the fine-grained distinction the coarse Clerk role can't
// carry. An HOD is a lecturer with department-wide visibility.
export const staffSubroleEnum = pgEnum("staff_subrole", ["lecturer", "hod"]);

// workbook_uploads.phase — Phase 1 reads identity columns only; Phase 2 reads
// a filled copy's score columns for one course.
export const uploadPhaseEnum = pgEnum("upload_phase", ["identity", "scores"]);

// workbook_uploads.status — lifecycle of a workbook ingestion.
export const uploadStatusEnum = pgEnum("upload_status", [
  "parsed",
  "reviewed",
  "committed",
  "rejected",
]);

// upload_rows.match_status — how a parsed row resolved to a student.
export const matchStatusEnum = pgEnum("match_status", [
  "matched",
  "ambiguous",
  "unmatched",
]);

// scores.status — draft → validated → published.
export const scoreStatusEnum = pgEnum("score_status", [
  "draft",
  "validated",
  "published",
]);

// Aggregation/insight scope levels. `student` is used only by llm_insights
// (personal insight); aggregates use the other five. `university` rows use the
// all-zeros UUID as scope_id (there is exactly one university).
export const scopeTypeEnum = pgEnum("scope_type", [
  "student",
  "course",
  "cohort",
  "department",
  "college",
  "university",
]);

// Honours classification derived from CGPA (5-point scale).
export const classificationEnum = pgEnum("classification", [
  "first_class",
  "second_class_upper",
  "second_class_lower",
  "third_class",
  "pass",
  "fail",
]);

// notifications_log.type / channel / status.
export const notificationTypeEnum = pgEnum("notification_type", [
  "result_release",
  "at_risk",
]);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "email",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
  "queued",
  "sent",
  "failed",
]);
