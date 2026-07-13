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
  /** sheet's hand-typed grade differs from the computed grade */
  mismatch: boolean;
  status: "matched" | "unmatched" | "flagged";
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
  };
}

interface Context {
  courseId: string;
  session: string;
  semester: "first" | "second";
  staffId: string;
  clerkUserId: string;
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
    const issues = [...r.issues];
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

    const status: Phase2PreviewRow["status"] = !match
      ? "unmatched"
      : issues.length > 0
        ? "flagged"
        : "matched";

    return {
      rowIndex: r.rowIndex,
      sheetName: r.sheetName,
      matricNo: r.matricNo,
      studentName: match?.studentName ?? null,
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
      committable: status === "matched" && computedTotal != null,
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
    },
  };
}

export interface CommitScoresResult {
  inserted: number;
  updated: number;
  audited: number;
  skipped: number;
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

  const result: CommitScoresResult = { inserted: 0, updated: 0, audited: 0, skipped: 0 };

  for (const row of rows) {
    const data = row.rawData as {
      matricNo: string;
      att: number | null;
      ca: number | null;
      exam: number | null;
    };
    const enrolmentId = enrolmentByMatric.get(normalizeMatric(data.matricNo));
    if (!enrolmentId || row.issues.length > 0 || data.att == null || data.ca == null || data.exam == null) {
      result.skipped++;
      continue;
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
