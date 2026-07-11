import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, scoreAuditLog, scores, students } from "@/db/schema";
import { gradeFromScore, MAX_SCORE } from "@/lib/grading";

export interface GradebookRow {
  enrolmentId: string;
  studentId: string;
  matricNo: string;
  caScore: number | null;
  examScore: number | null;
  totalScore: number | null;
  grade: string | null;
  status: "draft" | "validated" | "published" | null;
}

/** Load the gradebook for a course offering: one row per enrolled student. */
export async function getGradebook(
  db: Db,
  ctx: { courseId: string; session: string; semester: "first" | "second" },
): Promise<GradebookRow[]> {
  const rows = await db
    .select({
      enrolmentId: enrolments.id,
      studentId: students.id,
      matricNo: students.matricNo,
      caScore: scores.caScore,
      examScore: scores.examScore,
      totalScore: scores.totalScore,
      grade: scores.grade,
      status: scores.status,
    })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .leftJoin(scores, eq(scores.enrolmentId, enrolments.id))
    .where(
      and(
        eq(enrolments.courseId, ctx.courseId),
        eq(enrolments.session, ctx.session),
        eq(enrolments.semester, ctx.semester),
      ),
    );

  return rows
    .map((r) => ({
      enrolmentId: r.enrolmentId,
      studentId: r.studentId,
      matricNo: r.matricNo,
      caScore: r.caScore != null ? Number(r.caScore) : null,
      examScore: r.examScore != null ? Number(r.examScore) : null,
      totalScore: r.totalScore != null ? Number(r.totalScore) : null,
      grade: r.grade,
      status: r.status,
    }))
    .sort((a, b) => a.matricNo.localeCompare(b.matricNo));
}

export interface ManualScoreInput {
  enrolmentId: string;
  caScore: number | null;
  examScore: number | null;
}

export interface ManualSaveResult {
  saved: number;
  audited: number;
  errors: { enrolmentId: string; message: string }[];
}

function validate(ca: number | null, exam: number | null): string | null {
  for (const [label, v] of [
    ["CA", ca],
    ["exam", exam],
  ] as const) {
    if (v === null) continue;
    if (Number.isNaN(v)) return `${label} is not a number`;
    if (v < 0) return `${label} is negative`;
    if (v > MAX_SCORE) return `${label} exceeds ${MAX_SCORE}`;
  }
  if (ca !== null && exam !== null && ca + exam > MAX_SCORE) {
    return `CA + exam exceeds ${MAX_SCORE}`;
  }
  return null;
}

/**
 * Save manually-entered scores. Same validation as the upload path. Writes with
 * source_upload_id = null (distinguishable in reporting). Corrections to an
 * already-published score are logged, never silently overwritten.
 */
export async function saveManualScores(
  db: Db,
  editorStaffId: string,
  inputs: ManualScoreInput[],
): Promise<ManualSaveResult> {
  let saved = 0;
  let audited = 0;
  const errors: { enrolmentId: string; message: string }[] = [];

  for (const input of inputs) {
    const { caScore: ca, examScore: exam } = input;
    if (ca === null && exam === null) continue; // nothing entered

    const err = validate(ca, exam);
    if (err) {
      errors.push({ enrolmentId: input.enrolmentId, message: err });
      continue;
    }

    const total = (ca ?? 0) + (exam ?? 0);
    const grade = gradeFromScore(total);
    const values = {
      caScore: ca?.toString() ?? null,
      examScore: exam?.toString() ?? null,
      totalScore: total.toString(),
      grade,
    };

    const existing = await db.query.scores.findFirst({
      where: eq(scores.enrolmentId, input.enrolmentId),
    });

    if (!existing) {
      await db.insert(scores).values({
        enrolmentId: input.enrolmentId,
        ...values,
        enteredBy: editorStaffId,
        sourceUploadId: null,
        status: "validated",
      });
      saved++;
    } else {
      if (existing.status === "published") {
        await db.insert(scoreAuditLog).values({
          scoreId: existing.id,
          editedBy: editorStaffId,
          oldValue: {
            caScore: existing.caScore,
            examScore: existing.examScore,
            totalScore: existing.totalScore,
            grade: existing.grade,
          },
          newValue: values,
          reason: "manual correction",
        });
        audited++;
      }
      await db
        .update(scores)
        .set({ ...values, enteredBy: editorStaffId, sourceUploadId: null })
        .where(eq(scores.id, existing.id));
      saved++;
    }
  }

  return { saved, audited, errors };
}
