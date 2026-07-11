import { pgEnum } from "drizzle-orm/pg-core";

// Academic semester within a session (e.g. session "2023/2024").
export const semesterEnum = pgEnum("semester", ["first", "second"]);

// staff.role — the fine-grained distinction the coarse Clerk role can't carry.
export const staffRoleEnum = pgEnum("staff_role", ["lecturer", "hod"]);

// score_uploads.status — lifecycle of a spreadsheet ingestion.
export const uploadStatusEnum = pgEnum("upload_status", [
  "parsed",
  "mapped",
  "reviewed",
  "committed",
  "rejected",
]);

// score_upload_rows.match_status — how a row resolved to a student.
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

// The five aggregation/insight scope levels. `student` is used by
// llm_insights (personal insight); aggregates use course|class|dept|faculty.
export const scopeTypeEnum = pgEnum("scope_type", [
  "student",
  "course",
  "class",
  "department",
  "faculty",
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
