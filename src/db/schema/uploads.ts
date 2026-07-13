import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, pk } from "./_shared";
import {
  matchStatusEnum,
  semesterEnum,
  uploadPhaseEnum,
  uploadStatusEnum,
} from "./enums";
import { colleges, courses } from "./org";
import { students } from "./people";
import {
  adminForCollege,
  authUserId,
  isAdmin,
  selectPolicy,
  writePolicies,
} from "./rls";

/** Per-sheet summary stored on the upload for the review screen. */
export interface SheetSummary {
  sheetName: string;
  departmentCode: string | null;
  level: number | null;
  totalRows: number;
  okRows: number;
  flaggedRows: number;
  /** sheet-level problems, e.g. unrecognized sheet name */
  issues: string[];
}

// One uploaded workbook (Phase 1 identity import) or one returned filled
// sheet (Phase 2 score return — courseId set, usually a single sheet).
export const workbookUploads = pgTable(
  "workbook_uploads",
  {
    id: pk(),
    collegeId: uuid("college_id")
      .notNull()
      .references(() => colleges.id, { onDelete: "restrict" }),
    // Clerk user id of the uploader (admins may have no staff row).
    uploadedBy: text("uploaded_by").notNull(),
    session: varchar("session", { length: 9 }).notNull(),
    semester: semesterEnum("semester").notNull(),
    phase: uploadPhaseEnum("phase").notNull(),
    // Phase 2 only: which course the returned sheet carries scores for.
    courseId: uuid("course_id").references(() => courses.id, {
      onDelete: "restrict",
    }),
    fileName: text("file_name").notNull(),
    sheetSummary: jsonb("sheet_summary").$type<SheetSummary[]>(),
    status: uploadStatusEnum("status").notNull().default("parsed"),
    uploadedAt: createdAt(),
  },
  (t) => {
    const owns = sql`(${t.uploadedBy} = ${authUserId} or ${adminForCollege(t.collegeId)})`;
    return [
      selectPolicy("workbook_uploads_select", owns),
      ...writePolicies("workbook_uploads_owner", owns),
    ];
  },
);

// One row per parsed sheet row, with validation flags and match resolution.
export const uploadRows = pgTable(
  "upload_rows",
  {
    id: pk(),
    uploadId: uuid("upload_id")
      .notNull()
      .references(() => workbookUploads.id, { onDelete: "cascade" }),
    sheetName: text("sheet_name").notNull(),
    rowIndex: integer("row_index").notNull(), // 1-based sheet row number
    // The parsed row: matricNo, name, level, departmentCode, semester, and
    // (Phase 2) att/ca/exam + the sheet's own total/grade for mismatch display.
    rawData: jsonb("raw_data").$type<Record<string, unknown>>().notNull(),
    // Validation issues located by the parser, e.g. ["malformed matric"].
    issues: jsonb("issues").$type<string[]>().notNull().default([]),
    matchedStudentId: uuid("matched_student_id").references(() => students.id, {
      onDelete: "set null",
    }),
    matchStatus: matchStatusEnum("match_status").notNull().default("unmatched"),
    // e.g. { from: "U/25/CS/O314", to: "U/25/CS/0314", reason: "letter O→0" }
    suggestedCorrection: jsonb("suggested_correction").$type<{
      from: string;
      to: string;
      reason: string;
    } | null>(),
    resolved: boolean("resolved").notNull().default(false),
  },
  (t) => {
    const ownsParent = sql`(${t.uploadId} in (select u.id from workbook_uploads u where u.uploaded_by = ${authUserId}) or ${isAdmin})`;
    return [
      selectPolicy("upload_rows_select", ownsParent),
      ...writePolicies("upload_rows_owner", ownsParent),
    ];
  },
);
