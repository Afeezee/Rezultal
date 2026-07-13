import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, scoreAuditLog, scores, students } from "@/db/schema";
import { computeScore, ATT_MAX, CA_MAX, EXAM_MAX } from "@/lib/grading";

export interface GradebookRow {
  enrolmentId: string;
  matricNo: string;
  name: string;
  att: number | null;
  ca: number | null;
  exam: number | null;
  total: number | null;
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
      matricNo: students.matricNo,
      name: students.name,
      att: scores.attScore,
      ca: scores.caScore,
      exam: scores.examScore,
      total: scores.totalScore,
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
      matricNo: r.matricNo,
      name: r.name,
      att: r.att != null ? Number(r.att) : null,
      ca: r.ca != null ? Number(r.ca) : null,
      exam: r.exam != null ? Number(r.exam) : null,
      total: r.total != null ? Number(r.total) : null,
      grade: r.grade,
      status: r.status,
    }))
    .sort((a, b) => a.matricNo.localeCompare(b.matricNo));
}

export interface GradebookInput {
  enrolmentId: string;
  att: number | null;
  ca: number | null;
  exam: number | null;
}

export interface GradebookSaveResult {
  saved: number;
  audited: number;
  errors: { enrolmentId: string; message: string }[];
}

/** Save manually-entered scores (gradebook path). Recomputes total & grade. */
export async function saveGradebook(
  db: Db,
  staffId: string,
  inputs: GradebookInput[],
): Promise<GradebookSaveResult> {
  const result: GradebookSaveResult = { saved: 0, audited: 0, errors: [] };

  for (const input of inputs) {
    const { att, ca, exam } = input;
    if (att == null && ca == null && exam == null) continue; // nothing entered
    if (att == null || ca == null || exam == null) {
      result.errors.push({ enrolmentId: input.enrolmentId, message: "ATT, CA and EXAM are all required" });
      continue;
    }

    let total: number;
    let grade: string;
    try {
      ({ total, grade } = computeScore({ att, ca, exam }));
    } catch (e) {
      result.errors.push({ enrolmentId: input.enrolmentId, message: (e as Error).message });
      continue;
    }

    const values = {
      attScore: String(att),
      caScore: String(ca),
      examScore: String(exam),
      totalScore: String(total),
      grade,
    };

    const existing = await db.query.scores.findFirst({ where: eq(scores.enrolmentId, input.enrolmentId) });
    if (!existing) {
      await db.insert(scores).values({
        enrolmentId: input.enrolmentId,
        ...values,
        enteredBy: staffId,
        sourceUploadId: null,
        status: "validated",
      });
      result.saved++;
    } else {
      if (existing.status === "published") {
        await db.insert(scoreAuditLog).values({
          scoreId: existing.id,
          editedBy: staffId,
          oldValue: {
            att: existing.attScore, ca: existing.caScore, exam: existing.examScore,
            total: existing.totalScore, grade: existing.grade,
          },
          newValue: values,
          reason: "manual correction",
        });
        result.audited++;
      }
      await db
        .update(scores)
        .set({ ...values, enteredBy: staffId, sourceUploadId: null })
        .where(eq(scores.id, existing.id));
      result.saved++;
    }
  }

  return result;
}

export { ATT_MAX, CA_MAX, EXAM_MAX };
