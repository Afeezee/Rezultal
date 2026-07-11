import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import {
  enrolments,
  scoreAuditLog,
  scoreUploadRows,
  scoreUploads,
  scores,
  students,
} from "@/db/schema";
import { matchHeaders, type CanonicalField } from "./headerMatch";
import { matchRows, normalizeMatric, type EnrolmentCandidate } from "./matching";
import type { ParsedSheet } from "./parse";
import { extractRow, validateRow, type ValidatedRow } from "./validate";

export type FieldMapping = Record<CanonicalField, string | null>;

interface UploadContext {
  courseId: string;
  session: string;
  semester: "first" | "second";
}

/** Stage a: persist a parsed upload + rows, and suggest a column mapping. */
export async function createUpload(
  db: Db,
  params: UploadContext & {
    lecturerId: string;
    fileName: string;
    parsed: ParsedSheet;
  },
) {
  const suggested = matchHeaders(params.parsed.headers);

  const [upload] = await db
    .insert(scoreUploads)
    .values({
      lecturerId: params.lecturerId,
      courseId: params.courseId,
      session: params.session,
      semester: params.semester,
      fileName: params.fileName,
      originalHeaders: params.parsed.headers,
      columnMapping: suggested.mapping as Record<string, string>,
      status: "parsed",
    })
    .returning({ id: scoreUploads.id });

  if (params.parsed.rows.length > 0) {
    await db.insert(scoreUploadRows).values(
      params.parsed.rows.map((raw, i) => ({
        uploadId: upload.id,
        rowIndex: i,
        rawData: raw,
        matchStatus: "unmatched" as const,
      })),
    );
  }

  return {
    uploadId: upload.id,
    headers: params.parsed.headers,
    sampleRows: params.parsed.rows.slice(0, 3),
    suggested,
  };
}

/** Stage b: store the lecturer-confirmed column mapping. */
export async function saveMapping(db: Db, uploadId: string, mapping: FieldMapping) {
  await db
    .update(scoreUploads)
    .set({ columnMapping: mapping as Record<string, string>, status: "mapped" })
    .where(eq(scoreUploads.id, uploadId));
}

/** Build normalized-matric → enrolment candidates for a course offering. */
export async function buildEnrolmentLookup(
  db: Db,
  ctx: UploadContext,
): Promise<Map<string, EnrolmentCandidate[]>> {
  const rows = await db
    .select({
      studentId: students.id,
      enrolmentId: enrolments.id,
      matricNo: students.matricNo,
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

  const lookup = new Map<string, EnrolmentCandidate[]>();
  for (const r of rows) {
    const key = normalizeMatric(r.matricNo);
    const cand: EnrolmentCandidate = {
      studentId: r.studentId,
      enrolmentId: r.enrolmentId,
      studentName: r.matricNo,
    };
    const list = lookup.get(key);
    if (list) list.push(cand);
    else lookup.set(key, [cand]);
  }
  return lookup;
}

export interface PreviewRow {
  rowIndex: number;
  raw: Record<string, string>;
  validated: ValidatedRow;
  status: "matched" | "ambiguous" | "unmatched";
  studentName: string | null;
  enrolmentId: string | null;
  duplicateInFile: boolean;
  alreadyHasScore: boolean;
  committable: boolean;
}

export interface ReviewResult {
  uploadId: string;
  mapping: FieldMapping;
  rows: PreviewRow[];
  summary: {
    total: number;
    committable: number;
    matched: number;
    ambiguous: number;
    unmatched: number;
    withErrors: number;
    alreadyScored: number;
  };
}

/** Stage c+d: validate + match every row and produce the review preview. */
export async function reviewUpload(db: Db, uploadId: string): Promise<ReviewResult> {
  const upload = await db.query.scoreUploads.findFirst({
    where: eq(scoreUploads.id, uploadId),
  });
  if (!upload) throw new Error(`upload ${uploadId} not found`);

  const mapping = (upload.columnMapping ?? {}) as FieldMapping;
  const ctx: UploadContext = {
    courseId: upload.courseId,
    session: upload.session,
    semester: upload.semester,
  };

  const rawRows = await db
    .select()
    .from(scoreUploadRows)
    .where(eq(scoreUploadRows.uploadId, uploadId));
  rawRows.sort((a, b) => a.rowIndex - b.rowIndex);

  const validated = rawRows.map((r) =>
    validateRow(extractRow(r.rawData as Record<string, string>, mapping)),
  );

  const lookup = await buildEnrolmentLookup(db, ctx);
  const matches = matchRows(
    rawRows.map((r, i) => ({ rowIndex: r.rowIndex, matricNo: validated[i].matricNo })),
    lookup,
    await existingScoredEnrolmentIds(db, ctx),
  );

  // Persist match resolution back onto the rows.
  for (let i = 0; i < rawRows.length; i++) {
    await db
      .update(scoreUploadRows)
      .set({
        matchStatus: matches[i].status,
        matchedStudentId: matches[i].studentId,
      })
      .where(eq(scoreUploadRows.id, rawRows[i].id));
  }
  await db
    .update(scoreUploads)
    .set({ status: "reviewed" })
    .where(eq(scoreUploads.id, uploadId));

  const rows: PreviewRow[] = rawRows.map((r, i) => {
    const m = matches[i];
    const v = validated[i];
    const committable =
      v.errors.length === 0 && m.status === "matched" && m.enrolmentId !== null;
    return {
      rowIndex: r.rowIndex,
      raw: r.rawData as Record<string, string>,
      validated: v,
      status: m.status,
      studentName: m.studentName,
      enrolmentId: m.enrolmentId,
      duplicateInFile: m.duplicateInFile,
      alreadyHasScore: m.alreadyHasScore,
      committable,
    };
  });

  return {
    uploadId,
    mapping,
    rows,
    summary: {
      total: rows.length,
      committable: rows.filter((r) => r.committable).length,
      matched: rows.filter((r) => r.status === "matched").length,
      ambiguous: rows.filter((r) => r.status === "ambiguous").length,
      unmatched: rows.filter((r) => r.status === "unmatched").length,
      withErrors: rows.filter((r) => r.validated.errors.length > 0).length,
      alreadyScored: rows.filter((r) => r.alreadyHasScore).length,
    },
  };
}

async function existingScoredEnrolmentIds(
  db: Db,
  ctx: UploadContext,
): Promise<Set<string>> {
  const enr = await db
    .select({ id: enrolments.id })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.courseId, ctx.courseId),
        eq(enrolments.session, ctx.session),
        eq(enrolments.semester, ctx.semester),
      ),
    );
  const ids = enr.map((e) => e.id);
  if (ids.length === 0) return new Set();
  const scored = await db
    .select({ enrolmentId: scores.enrolmentId })
    .from(scores)
    .where(inArray(scores.enrolmentId, ids));
  return new Set(scored.map((s) => s.enrolmentId));
}

export interface CommitResult {
  inserted: number;
  updated: number;
  skipped: number;
  audited: number;
}

/**
 * Stage e: write committable rows to `scores` (status `validated`). Corrections
 * to an already-PUBLISHED score are logged to score_audit_log, never silently
 * overwritten.
 */
export async function commitUpload(
  db: Db,
  uploadId: string,
  editorStaffId: string,
): Promise<CommitResult> {
  const review = await reviewUpload(db, uploadId);
  const upload = await db.query.scoreUploads.findFirst({
    where: eq(scoreUploads.id, uploadId),
  });
  if (!upload) throw new Error(`upload ${uploadId} not found`);

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let audited = 0;

  for (const row of review.rows) {
    if (!row.committable || !row.enrolmentId) {
      skipped++;
      continue;
    }
    const v = row.validated;
    const values = {
      caScore: v.caScore?.toString() ?? null,
      examScore: v.examScore?.toString() ?? null,
      totalScore: v.totalScore?.toString() ?? null,
      grade: v.grade,
    };

    const existing = await db.query.scores.findFirst({
      where: eq(scores.enrolmentId, row.enrolmentId),
    });

    if (!existing) {
      const [created] = await db
        .insert(scores)
        .values({
          enrolmentId: row.enrolmentId,
          ...values,
          enteredBy: editorStaffId,
          sourceUploadId: uploadId,
          status: "validated",
        })
        .returning({ id: scores.id });
      await linkRow(db, uploadId, row.rowIndex, created.id);
      inserted++;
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
          reason: "corrective re-upload",
        });
        audited++;
      }
      await db
        .update(scores)
        .set({ ...values, sourceUploadId: uploadId, enteredBy: editorStaffId })
        .where(eq(scores.id, existing.id));
      await linkRow(db, uploadId, row.rowIndex, existing.id);
      updated++;
    }
  }

  await db
    .update(scoreUploads)
    .set({ status: "committed" })
    .where(eq(scoreUploads.id, uploadId));

  return { inserted, updated, skipped, audited };
}

async function linkRow(db: Db, uploadId: string, rowIndex: number, scoreId: string) {
  await db
    .update(scoreUploadRows)
    .set({ resolvedScoreId: scoreId, matchStatus: "matched" })
    .where(
      and(
        eq(scoreUploadRows.uploadId, uploadId),
        eq(scoreUploadRows.rowIndex, rowIndex),
      ),
    );
}
