import { sql } from "drizzle-orm";
import {
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, pk } from "./_shared";
import { matchStatusEnum, semesterEnum, uploadStatusEnum } from "./enums";
import { courses } from "./org";
import { staff, students } from "./people";
import { scores } from "./scores";
import {
  currentStaffId,
  isAdmin,
  selectPolicy,
  writePolicies,
} from "./rls";

// One spreadsheet upload for a course/session/semester. Owned by the
// uploading lecturer; only they (or an admin) can see or mutate it.
export const scoreUploads = pgTable(
  "score_uploads",
  {
    id: pk(),
    lecturerId: uuid("lecturer_id")
      .notNull()
      .references(() => staff.id, { onDelete: "restrict" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
    fileName: text("file_name").notNull(),
    originalHeaders: jsonb("original_headers").$type<string[]>(),
    columnMapping: jsonb("column_mapping").$type<Record<string, string>>(),
    status: uploadStatusEnum("status").notNull().default("parsed"),
    errorLog: jsonb("error_log").$type<unknown[]>(),
    uploadedAt: createdAt(),
  },
  (t) => {
    const owns = sql`(${t.lecturerId} = ${currentStaffId} or ${isAdmin})`;
    return [
      selectPolicy("score_uploads_owner_select", owns),
      ...writePolicies("score_uploads_owner", owns),
    ];
  },
);

// One raw row from an upload, with its match resolution. Access follows the
// parent upload's ownership.
export const scoreUploadRows = pgTable(
  "score_upload_rows",
  {
    id: pk(),
    uploadId: uuid("upload_id")
      .notNull()
      .references(() => scoreUploads.id, { onDelete: "cascade" }),
    rowIndex: integer("row_index").notNull(),
    rawData: jsonb("raw_data").$type<Record<string, unknown>>().notNull(),
    matchedStudentId: uuid("matched_student_id").references(() => students.id, {
      onDelete: "set null",
    }),
    matchStatus: matchStatusEnum("match_status").notNull().default("unmatched"),
    resolvedScoreId: uuid("resolved_score_id").references(() => scores.id, {
      onDelete: "set null",
    }),
  },
  (t) => {
    const ownsParent = sql`(${t.uploadId} in (select u.id from score_uploads u where u.lecturer_id = ${currentStaffId}) or ${isAdmin})`;
    return [
      selectPolicy("score_upload_rows_owner_select", ownsParent),
      ...writePolicies("score_upload_rows_owner", ownsParent),
    ];
  },
);
