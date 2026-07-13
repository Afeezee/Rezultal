import { sql } from "drizzle-orm";
import {
  jsonb,
  numeric,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authenticatedRole } from "drizzle-orm/neon";
import { createdAt, pk } from "./_shared";
import { scoreStatusEnum } from "./enums";
import { enrolments } from "./enrolments";
import { staff } from "./people";
import { workbookUploads } from "./uploads";
import {
  currentHodDeptId,
  currentStaffId,
  currentStudentId,
  isAdmin,
  selectPolicy,
} from "./rls";

// SQL fragment: enrolments whose course the caller is assigned to teach.
const enrolmentsCallerAssigned = sql`(select e.id from enrolments e where app.caller_assigned(e.course_id))`;

// The canonical score for one enrolment. ATT/CA/EXAM come from the lecturer
// (sheet re-upload or gradebook); TOTAL and GRADE are ALWAYS computed by the
// app's calculation engine — never taken from the spreadsheet.
export const scores = pgTable(
  "scores",
  {
    id: pk(),
    enrolmentId: uuid("enrolment_id")
      .notNull()
      .references(() => enrolments.id, { onDelete: "cascade" }),
    attScore: numeric("att_score", { precision: 5, scale: 2 }), // max 10
    caScore: numeric("ca_score", { precision: 5, scale: 2 }), // max 20
    examScore: numeric("exam_score", { precision: 5, scale: 2 }), // max 70
    totalScore: numeric("total_score", { precision: 5, scale: 2 }), // computed
    grade: varchar("grade", { length: 2 }), // computed
    enteredBy: uuid("entered_by")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    enteredAt: createdAt(),
    // Set for sheet-uploaded rows; null for gradebook-entered rows.
    sourceUploadId: uuid("source_upload_id").references(
      () => workbookUploads.id,
      { onDelete: "set null" },
    ),
    status: scoreStatusEnum("status").notNull().default("draft"),
  },
  (t) => [
    unique("scores_enrolment_unique").on(t.enrolmentId),

    // ── SELECT ──────────────────────────────────────────────────────────────
    selectPolicy(
      "scores_student_select",
      sql`${t.enrolmentId} in (select e.id from enrolments e where e.student_id = ${currentStudentId})`,
    ),
    selectPolicy(
      "scores_lecturer_select",
      sql`${t.enrolmentId} in ${enrolmentsCallerAssigned}`,
    ),
    selectPolicy(
      "scores_hod_select",
      sql`${t.enrolmentId} in (select e.id from enrolments e join courses c on c.id = e.course_id where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("scores_admin_select", isAdmin),

    // ── INSERT / UPDATE (assigned lecturer, or admin) ────────────────────────
    pgPolicy("scores_write_insert", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`(${t.enrolmentId} in ${enrolmentsCallerAssigned} or ${isAdmin})`,
    }),
    pgPolicy("scores_write_update", {
      for: "update",
      to: authenticatedRole,
      using: sql`(${t.enrolmentId} in ${enrolmentsCallerAssigned} or ${isAdmin})`,
      withCheck: sql`(${t.enrolmentId} in ${enrolmentsCallerAssigned} or ${isAdmin})`,
    }),
    // ── DELETE (admin only) ──────────────────────────────────────────────────
    pgPolicy("scores_admin_delete", {
      for: "delete",
      to: authenticatedRole,
      using: isAdmin,
    }),
  ],
);

// Append-only audit trail for every edit to an ALREADY-PUBLISHED score.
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
    selectPolicy(
      "score_audit_editor_select",
      sql`${t.editedBy} = ${currentStaffId}`,
    ),
    selectPolicy(
      "score_audit_hod_select",
      sql`${t.scoreId} in (select s.id from scores s join enrolments e on e.id = s.enrolment_id join courses c on c.id = e.course_id where c.department_id = ${currentHodDeptId})`,
    ),
    selectPolicy("score_audit_admin_select", isAdmin),
    // Insert only as oneself or admin. Append-only: no UPDATE/DELETE policies.
    pgPolicy("score_audit_insert", {
      for: "insert",
      to: authenticatedRole,
      withCheck: sql`(${t.editedBy} = ${currentStaffId} or ${isAdmin})`,
    }),
  ],
);
