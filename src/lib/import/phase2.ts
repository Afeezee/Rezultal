import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import {
  courses,
  enrolments,
  scoreAuditLog,
  scores,
  students,
  uploadRows,
  workbookUploads,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { computeScore } from "@/lib/grading";
import { parseWorkbook, normalizeMatric } from "@/lib/parser";
import { findOrCreateCohort } from "@/lib/org/query";
import { loadCollegeConfig } from "./configLoader";

export interface Phase2PreviewRow {
  rowIndex: number;
  sheetName: string;
  matricNo: string;
  studentName: string | null;
  enrolmentId: string | null;
  att: number | null;
  ca: number | null;
  exam: number | null;
  computedTotal: number | null;
  computedGrade: string | null;
  sheetTotal: number | null;
  sheetGrade: string | null;
  /** no existing enrolment matched this matric — committing will create the
   *  student + enrolment from this row's own identity columns, so a lecturer
   *  never needs a separate Phase 1 import to return results. */
  willCreateStudent: boolean;
  /** sheet's hand-typed grade differs from the computed grade */
  mismatch: boolean;
  status: "matched" | "unmatched" | "flagged" | "new";
  issues: string[];
  committable: boolean;
  alreadyScored: boolean;
}

export interface Phase2Preview {
  uploadId: string;
  rows: Phase2PreviewRow[];
  summary: {
    total: number;
    committable: number;
    unmatched: number;
    flagged: number;
    mismatches: number;
    alreadyScored: number;
    newStudents: number;
  };
}

interface Context {
  courseId: string;
  session: string;
  semester: "first" | "second";
  staffId: string;
  clerkUserId: string;
}

// Phase 2 already knows the authoritative course offering from the lecturer's
// assignment, so we intentionally do NOT block upload/commit on Phase 1-style
// vocabulary drift (department spellings, sheet prefixes, exact college
// matric-code tables). At this stage, the only data that must still be sound
// enough to process is: a usable matric, a name when bootstrapping a new
// student, and numeric ATT/CA/EXAM values.
const GENERIC_MATRIC_RE = /^[A-Z]{1,2}\/\d{2}\/[A-Z0-9]{2,4}\/[A-Z0-9]{3,5}$/;

function normalizeScoreReturnIssues(args: {
  matricNo: string;
  hasExistingStudent: boolean;
  issues: string[];
}): string[] {
  return args.issues.filter((issue) => {
    if (issue.startsWith("unknown department spelling")) return false;
    if (issue.startsWith("unreadable semester")) return false;
    if (issue.startsWith("unreadable level")) return false;
    if (issue === "missing name" && args.hasExistingStudent) return false;
    if (
      issue.startsWith("malformed matric") &&
      GENERIC_MATRIC_RE.test(normalizeMatric(args.matricNo))
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Parse a lecturer's returned (filled) copy of a cohort sheet, match rows to
 * existing enrolments for the course offering, RECOMPUTE total & grade, and
 * build a review preview (never trusting the sheet's own total/grade). Persists
 * a workbook_uploads(phase=scores) + upload_rows for audit.
 */
export async function reviewScoreReturn(
  db: Db,
  ctx: Context,
  file: { name: string; buffer: Buffer },
): Promise<Phase2Preview> {
  const course = await db.query.courses.findFirst({ where: eq(courses.id, ctx.courseId) });
  if (!course) throw new Error("Course not found");

  const collegeId = await collegeIdForCourse(db, ctx.courseId);
  const config = await loadCollegeConfig(db, collegeId);
  if (!config) throw new Error("College config not found");

  const parsed = parseWorkbook(file.buffer, config, "scores");
  const allRows = parsed.sheets.flatMap((s) =>
    s.rows.map((r) => ({ ...r, sheetName: s.sheetName })),
  );

  // Build the enrolment lookup for THIS course offering, keyed by matric.
  const enrolmentRows = await db
    .select({
      enrolmentId: enrolments.id,
      studentId: students.id,
      matricNo: students.matricNo,
      studentName: students.name,
    })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.courseId, ctx.courseId),
        eq(enrolments.session, ctx.session),
        eq(enrolments.semester, ctx.semester),
      ),
    );
  const byMatric = new Map(enrolmentRows.map((e) => [normalizeMatric(e.matricNo), e]));

  const scoredEnrolmentIds = new Set(
    (
      await db
        .select({ enrolmentId: scores.enrolmentId })
        .from(scores)
        .where(
          inArray(
            scores.enrolmentId,
            enrolmentRows.length ? enrolmentRows.map((e) => e.enrolmentId) : ["00000000-0000-0000-0000-000000000000"],
          ),
        )
    ).map((s) => s.enrolmentId),
  );

  const rows: Phase2PreviewRow[] = allRows.map((r) => {
    const match = byMatric.get(normalizeMatric(r.matricNo));
    const issues = normalizeScoreReturnIssues({
      matricNo: r.matricNo,
      hasExistingStudent: !!match,
      issues: r.issues,
    });
    let computedTotal: number | null = null;
    let computedGrade: string | null = null;

    if (r.att != null && r.ca != null && r.exam != null && issues.length === 0) {
      try {
        const c = computeScore({ att: r.att, ca: r.ca, exam: r.exam });
        computedTotal = c.total;
        computedGrade = c.grade;
      } catch (e) {
        issues.push((e as Error).message);
      }
    } else if (r.att == null && r.ca == null && r.exam == null) {
      issues.push("no scores entered");
    }

    const mismatch =
      computedGrade != null && r.sheetGrade != null &&
      computedGrade.toUpperCase() !== r.sheetGrade.trim().toUpperCase();

    // No existing enrolment for this matric in this course offering. If the
    // row's own identity + scores are otherwise clean, it isn't a dead end —
    // committing will create the student + enrolment from this row itself
    // (bootstrapping Phase 1 identity data on demand), so a lecturer never
    // needs a separate admin-run workbook import before they can return
    // results for their assigned course.
    const status: Phase2PreviewRow["status"] = !match
      ? issues.length === 0 && computedTotal != null
        ? "new"
        : "unmatched"
      : issues.length > 0
        ? "flagged"
        : "matched";

    return {
      rowIndex: r.rowIndex,
      sheetName: r.sheetName,
      matricNo: r.matricNo,
      studentName: match?.studentName ?? r.name,
      enrolmentId: match?.enrolmentId ?? null,
      att: r.att,
      ca: r.ca,
      exam: r.exam,
      computedTotal,
      computedGrade,
      sheetTotal: r.sheetTotal,
      sheetGrade: r.sheetGrade,
      mismatch,
      status,
      issues,
      willCreateStudent: status === "new",
      committable: (status === "matched" || status === "new") && computedTotal != null,
      alreadyScored: match ? scoredEnrolmentIds.has(match.enrolmentId) : false,
    };
  });

  const [upload] = await db
    .insert(workbookUploads)
    .values({
      collegeId,
      uploadedBy: ctx.clerkUserId,
      session: ctx.session,
      semester: ctx.semester,
      phase: "scores",
      courseId: ctx.courseId,
      fileName: file.name,
      sheetSummary: parsed.sheets.map((s) => ({
        sheetName: s.sheetName,
        departmentCode: s.department?.code ?? null,
        level: s.level,
        totalRows: s.rows.length,
        okRows: s.rows.filter((x) => x.issues.length === 0).length,
        flaggedRows: s.rows.filter((x) => x.issues.length > 0).length,
        issues: s.issues,
      })),
      status: "reviewed",
    })
    .returning({ id: workbookUploads.id });

  if (rows.length) {
    await db.insert(uploadRows).values(
      rows.map((r) => ({
        uploadId: upload.id,
        sheetName: r.sheetName,
        rowIndex: r.rowIndex,
        rawData: {
          matricNo: r.matricNo,
          name: r.studentName,
          att: r.att,
          ca: r.ca,
          exam: r.exam,
          computedTotal: r.computedTotal,
          computedGrade: r.computedGrade,
          sheetTotal: r.sheetTotal,
          sheetGrade: r.sheetGrade,
        } as Record<string, unknown>,
        issues: r.issues,
        matchedStudentId: null,
        matchStatus: (r.status === "unmatched" ? "unmatched" : "matched") as "matched" | "unmatched",
        resolved: r.committable,
      })),
    );
  }

  return {
    uploadId: upload.id,
    rows,
    summary: {
      total: rows.length,
      committable: rows.filter((r) => r.committable).length,
      unmatched: rows.filter((r) => r.status === "unmatched").length,
      flagged: rows.filter((r) => r.status === "flagged").length,
      mismatches: rows.filter((r) => r.mismatch).length,
      alreadyScored: rows.filter((r) => r.alreadyScored).length,
      newStudents: rows.filter((r) => r.status === "new").length,
    },
  };
}

export interface CommitScoresResult {
  inserted: number;
  updated: number;
  audited: number;
  skipped: number;
  autoEnrolled: number;
}

/**
 * Commit reviewed score rows to `scores` (status validated). Re-derives
 * everything from the persisted upload_rows so the client can't tamper.
 * Corrections to already-PUBLISHED scores are audit-logged.
 */
export async function commitScoreReturn(
  db: Db,
  ctx: Context,
  uploadId: string,
): Promise<CommitScoresResult> {
  const upload = await db.query.workbookUploads.findFirst({
    where: eq(workbookUploads.id, uploadId),
  });
  if (!upload || upload.phase !== "scores" || upload.courseId !== ctx.courseId) {
    throw new Error("Upload not found for this course");
  }

  const course = await db.query.courses.findFirst({ where: eq(courses.id, ctx.courseId) });
  if (!course) throw new Error("Course not found");

  const rows = await db.select().from(uploadRows).where(eq(uploadRows.uploadId, uploadId));

  const enrolmentRows = await db
    .select({ enrolmentId: enrolments.id, matricNo: students.matricNo })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.courseId, ctx.courseId),
        eq(enrolments.session, ctx.session),
        eq(enrolments.semester, ctx.semester),
      ),
    );
  const enrolmentByMatric = new Map(enrolmentRows.map((e) => [normalizeMatric(e.matricNo), e.enrolmentId]));

  const result: CommitScoresResult = { inserted: 0, updated: 0, audited: 0, skipped: 0, autoEnrolled: 0 };

  for (const row of rows) {
    const data = row.rawData as {
      matricNo: string;
      name?: string | null;
      att: number | null;
      ca: number | null;
      exam: number | null;
    };
    if (row.issues.length > 0 || data.att == null || data.ca == null || data.exam == null || !data.matricNo) {
      result.skipped++;
      continue;
    }

    let enrolmentId = enrolmentByMatric.get(normalizeMatric(data.matricNo));
    if (!enrolmentId) {
      // Bootstrap: no Phase 1 import created this student yet -- create the
      // student + enrolment from the sheet's own identity columns, scoped to
      // this course's own department/level (never inferred cross-sheet).
      enrolmentId = await resolveOrCreateEnrolment(db, {
        courseId: ctx.courseId,
        departmentId: course.departmentId,
        level: course.level,
        session: ctx.session,
        semester: ctx.semester,
        matricNo: data.matricNo,
        name: data.name?.trim() || data.matricNo,
      });
      enrolmentByMatric.set(normalizeMatric(data.matricNo), enrolmentId);
      result.autoEnrolled++;
    }
    const { total, grade } = computeScore({ att: data.att, ca: data.ca, exam: data.exam });
    const values = {
      attScore: String(data.att),
      caScore: String(data.ca),
      examScore: String(data.exam),
      totalScore: String(total),
      grade,
    };

    const existing = await db.query.scores.findFirst({ where: eq(scores.enrolmentId, enrolmentId) });
    if (!existing) {
      await db.insert(scores).values({
        enrolmentId,
        ...values,
        enteredBy: ctx.staffId,
        sourceUploadId: uploadId,
        status: "validated",
      });
      result.inserted++;
    } else {
      if (existing.status === "published") {
        await db.insert(scoreAuditLog).values({
          scoreId: existing.id,
          editedBy: ctx.staffId,
          oldValue: {
            att: existing.attScore, ca: existing.caScore, exam: existing.examScore,
            total: existing.totalScore, grade: existing.grade,
          },
          newValue: values,
          reason: "corrective re-upload",
        });
        result.audited++;
      }
      await db
        .update(scores)
        .set({ ...values, sourceUploadId: uploadId, enteredBy: ctx.staffId })
        .where(eq(scores.id, existing.id));
      result.updated++;
    }
  }

  await db.update(workbookUploads).set({ status: "committed" }).where(eq(workbookUploads.id, uploadId));
  await logAudit(db, {
    actorClerkUserId: ctx.clerkUserId,
    action: "scores.committed",
    targetType: "course",
    targetId: ctx.courseId,
    metadata: { uploadId, session: ctx.session, semester: ctx.semester, ...result },
  });

  return result;
}

async function collegeIdForCourse(db: Db, courseId: string): Promise<string> {
  const { departments } = await import("@/db/schema");
  const [row] = await db
    .select({ collegeId: departments.collegeId })
    .from(courses)
    .innerJoin(departments, eq(departments.id, courses.departmentId))
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!row) throw new Error("Course/department not found");
  return row.collegeId;
}

/**
 * Find (or create) the student + enrolment for a matric that has no existing
 * enrolment in this course offering. Used to bootstrap identity data straight
 * from a lecturer's score-return sheet when no separate Phase 1 workbook
 * import has been run for this department yet. Never overwrites an existing
 * student's own department/level/cohort — only links a NEW enrolment for
 * them in this course if they already exist under that matric.
 */
async function resolveOrCreateEnrolment(
  db: Db,
  args: {
    courseId: string;
    departmentId: string;
    level: number;
    session: string;
    semester: "first" | "second";
    matricNo: string;
    name: string;
  },
): Promise<string> {
  let student = await db.query.students.findFirst({
    where: eq(students.matricNo, args.matricNo),
  });
  if (!student) {
    const cohortId = await findOrCreateCohort(db, args.departmentId, args.level, args.session);
    const [created] = await db
      .insert(students)
      .values({
        matricNo: args.matricNo,
        name: args.name,
        level: args.level,
        departmentId: args.departmentId,
        cohortId,
      })
      .onConflictDoNothing({ target: students.matricNo })
      .returning();
    student =
      created ??
      (await db.query.students.findFirst({ where: eq(students.matricNo, args.matricNo) }));
  }
  if (!student) throw new Error(`Could not resolve or create student ${args.matricNo}`);

  const existingEnrolment = await db.query.enrolments.findFirst({
    where: and(
      eq(enrolments.studentId, student.id),
      eq(enrolments.courseId, args.courseId),
      eq(enrolments.session, args.session),
      eq(enrolments.semester, args.semester),
    ),
  });
  if (existingEnrolment) return existingEnrolment.id;

  const [enrolment] = await db
    .insert(enrolments)
    .values({
      studentId: student.id,
      courseId: args.courseId,
      session: args.session,
      semester: args.semester,
    })
    .onConflictDoNothing()
    .returning();
  if (enrolment) return enrolment.id;

  // Lost a race with a concurrent insert of the same enrolment.
  const row = await db.query.enrolments.findFirst({
    where: and(
      eq(enrolments.studentId, student.id),
      eq(enrolments.courseId, args.courseId),
      eq(enrolments.session, args.session),
      eq(enrolments.semester, args.semester),
    ),
  });
  if (!row) throw new Error("Could not resolve or create enrolment");
  return row.id;
}
