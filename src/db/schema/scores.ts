import { sql } from "drizzle-orm";
import {
  jsonb,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authenticatedRole } from "drizzle-orm/neon";
import { createdAt, pk } from "./_shared";
import { scoreStatusEnum } from "./enums";
import { enrolments } from "./enrolments";
import { staff } from "./people";
import { scoreUploads } from "./uploads";
import {
  currentHodDeptId,
  currentStaffId,
  currentStudentId,
  isAdmin,
  selectPolicy,
} from "./rls";

// SQL fragment: enrolments whose course the caller teaches. Uses the SECURITY
// DEFINER app.caller_teaches() helper (bypasses RLS → no recursion).
const enrolmentsCallerTeaches = sql`(select e.id from enrolments e where app.caller_teaches(e.course_id))`;

// The canonical score for one enrolment. Written by both the spreadsheet
// pipeline (source_upload_id set) and manual entry (source_upload_id null).
export const scores = pgTable(
  "scores",
  {
    id: pk(),
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    caScore: numeric("ca_score", { precision: 5, scale: 2 }),
    examScore: numeric("exam_score", { precision: 5, scale: 2 }),
    totalScore: numeric("total_score", { precision: 5, scale: 2 }),
    grade: varchar("grade", { length: 2 }),
    enteredBy: uuid("entered_by")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    enteredAt: createdAt(),
    // Null for manually-entered rows; set for spreadsheet-sourced rows.
    sourceUploadId: uuid("source_upload_id").references(() => scoreUploads.id, {
      onDelete: "set null",
    }),
    status: scoreStatusEnum("status").notNull().default("draft"),
  },
  (t) => [
    // ── SELECT ──────────────────────────────────────────────────────────────
    // Student: only their own scores.
    selectPolicy(
      "scores_student_select",
      sql`${t.enrolmentId} in (select e.id from enrolments e where e.student_id = ${currentStudentId})`,
    ),
    // Lecturer: scores for courses they teach.
    selectPolicy(
      "scores_lecturer_select",
      sql`${t.enrolmentId} in ${enrolmentsCallerTeaches}`,
    ),
    // HOD: scores for courses in their department.
    selectPolicy(
      "scores_hod_select",
      sql`${t.enrolmentId} in (select e.id from enrolments e join courses c on c.id = e.course_id where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("scores_admin_select", isAdmin),

    // ── INSERT / UPDATE (lecturer teaching the course, or admin) ────────────
    pgPolicy("scores_write_insert", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`(${t.enrolmentId} in ${enrolmentsCallerTeaches} or ${isAdmin})`,
    }),
    pgPolicy("scores_write_update", {
      for: "update",
      to: authenticatedRole,
      using: sql`(${t.enrolmentId} in ${enrolmentsCallerTeaches} or ${isAdmin})`,
      withCheck: sql`(${t.enrolmentId} in ${enrolmentsCallerTeaches} or ${isAdmin})`,
    }),
    // ── DELETE (admin only — lecturers may not delete) ──────────────────────
    pgPolicy("scores_admin_delete", {
      for: "delete",
      to: authenticatedRole,
      using: isAdmin,
    }),
  ],
);

// Append-only audit trail. Written on every edit to an ALREADY-PUBLISHED score,
// whether the edit came from manual correction or a corrective re-upload.
// Readable only by HOD/admin and the original editor — never by students.
export const scoreAuditLog = pgTable(
  "score_audit_log",
  {
    id: pk(),
    scoreId: uuid("score_id")
      .notNull()
      .references(() => scores.id, { onDelete: "cascade" }),
    editedBy: uuid("edited_by")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    oldValue: jsonb("old_value").$type<Record<string, unknown>>(),
    newValue: jsonb("new_value").$type<Record<string, unknown>>(),
    editedAt: timestamp("edited_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    reason: text("reason"),
  },
  (t) => [
    // Original editor sees their own audit entries.
    selectPolicy(
      "score_audit_editor_select",
      sql`${t.editedBy} = ${currentStaffId}`,
    ),
    // HOD sees audit entries for scores in their department.
    selectPolicy(
      "score_audit_hod_select",
      sql`${t.scoreId} in (select s.id from scores s join enrolments e on e.id = s.enrolment_id join courses c on c.id = e.course_id where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("score_audit_admin_select", isAdmin),
    // Insert only as oneself (the editing staff) or admin. Append-only:
    // no UPDATE/DELETE policies, so authenticated can never rewrite history.
    pgPolicy("score_audit_insert", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`(${t.editedBy} = ${currentStaffId} or ${isAdmin})`,
    }),
  ],
);
