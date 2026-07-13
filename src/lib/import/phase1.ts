import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  cohorts,
  courses,
  enrolments,
  students,
  uploadRows,
  workbookUploads,
  type SheetSummary,
} from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { parseWorkbook, type CollegeConfig, type ParsedRow } from "@/lib/parser";
import { loadCollegeConfig } from "./configLoader";

interface CreateArgs {
  collegeId: string;
  uploadedBy: string;
  session: string;
  semester: "first" | "second";
  fileName: string;
  buffer: Buffer;
}

/** Stage: parse the workbook, persist rows + per-sheet summary for review. */
export async function createIdentityUpload(db: Db, args: CreateArgs) {
  const config = await loadCollegeConfig(db, args.collegeId);
  if (!config) throw new Error("College config not found");

  const parsed = parseWorkbook(args.buffer, config, "identity");

  const summaries: SheetSummary[] = parsed.sheets.map((s) => ({
    sheetName: s.sheetName,
    departmentCode: s.department?.code ?? null,
    level: s.level,
    totalRows: s.rows.length,
    okRows: s.rows.filter((r) => r.issues.length === 0).length,
    flaggedRows: s.rows.filter((r) => r.issues.length > 0).length,
    issues: s.issues,
  }));

  const [upload] = await db
    .insert(workbookUploads)
    .values({
      collegeId: args.collegeId,
      uploadedBy: args.uploadedBy,
      session: args.session,
      semester: args.semester,
      phase: "identity",
      fileName: args.fileName,
      sheetSummary: summaries,
      status: "parsed",
    })
    .returning({ id: workbookUploads.id });

  // Persist every row (flagged or not). Match to an existing student by matric
  // so re-uploads show "already imported".
  const allMatrics = parsed.sheets.flatMap((s) =>
    s.rows.filter((r) => r.issues.length === 0).map((r) => r.matricNo),
  );
  const existing = allMatrics.length
    ? await db
        .select({ id: students.id, matricNo: students.matricNo })
        .from(students)
        .where(inArray(students.matricNo, allMatrics))
    : [];
  const existingByMatric = new Map(existing.map((e) => [e.matricNo, e.id]));

  const rowValues = parsed.sheets.flatMap((s) =>
    s.rows.map((r) => ({
      uploadId: upload.id,
      sheetName: s.sheetName,
      rowIndex: r.rowIndex,
      rawData: {
        matricNo: r.matricNo,
        name: r.name,
        level: s.level,
        departmentCode: s.department?.code ?? r.departmentCode,
        semester: r.semester,
      } as Record<string, unknown>,
      issues: r.issues,
      matchedStudentId: existingByMatric.get(r.matricNo) ?? null,
      matchStatus: (existingByMatric.has(r.matricNo) ? "matched" : "unmatched") as
        | "matched"
        | "unmatched",
      suggestedCorrection: r.suggestedCorrection,
      resolved: r.issues.length === 0,
    })),
  );
  if (rowValues.length) await db.insert(uploadRows).values(rowValues);

  await logAudit(db, {
    actorClerkUserId: args.uploadedBy,
    action: "workbook.parsed",
    targetType: "workbook_upload",
    targetId: upload.id,
    metadata: { phase: "identity", sheets: summaries.length, file: args.fileName },
  });

  return { uploadId: upload.id, summaries };
}

export interface CommitResult {
  studentsCreated: number;
  studentsUpdated: number;
  cohortsCreated: number;
  enrolmentsCreated: number;
  rowsSkipped: number;
}

/**
 * Commit: create/update students + cohorts + enrolments in bulk. IDEMPOTENT —
 * re-running (or importing another college) never disturbs existing data.
 * Only rows with no blocking issues are committed; flagged rows are left for
 * the reviewer to resolve.
 */
export async function commitIdentityUpload(
  db: Db,
  uploadId: string,
): Promise<CommitResult> {
  const upload = await db.query.workbookUploads.findFirst({
    where: eq(workbookUploads.id, uploadId),
  });
  if (!upload) throw new Error("Upload not found");
  if (upload.phase !== "identity") throw new Error("Not an identity upload");

  const config = await loadCollegeConfig(db, upload.collegeId);
  if (!config) throw new Error("College config not found");
  const deptIdByCode = await departmentIdMap(db, upload.collegeId);

  const rows = await db
    .select()
    .from(uploadRows)
    .where(eq(uploadRows.uploadId, uploadId));

  const result: CommitResult = {
    studentsCreated: 0,
    studentsUpdated: 0,
    cohortsCreated: 0,
    enrolmentsCreated: 0,
    rowsSkipped: 0,
  };

  // ── Resolve committable rows (skip flagged / unresolvable) ────────────────
  interface Committable {
    matricNo: string;
    name: string;
    level: number;
    deptId: string;
  }
  const committable: Committable[] = [];
  for (const row of rows) {
    const data = row.rawData as {
      matricNo: string;
      name: string;
      level: number | null;
      departmentCode: string | null;
    };
    const deptId = data.departmentCode ? deptIdByCode.get(data.departmentCode) : undefined;
    if (row.issues.length > 0 || !deptId || data.level == null || !data.matricNo) {
      result.rowsSkipped++;
      continue;
    }
    committable.push({ matricNo: data.matricNo, name: data.name, level: data.level, deptId });
  }

  const distinctDeptLevel = new Map<string, { deptId: string; level: number }>();
  for (const c of committable) distinctDeptLevel.set(`${c.deptId}|${c.level}`, { deptId: c.deptId, level: c.level });

  // ── Cohorts: ensure one per (dept, level, session) in one batch ───────────
  const cohortIdByKey = new Map<string, string>();
  if (distinctDeptLevel.size > 0) {
    const before = await db
      .select({ id: cohorts.id })
      .from(cohorts)
      .where(eq(cohorts.session, upload.session));
    const beforeIds = new Set(before.map((c) => c.id));
    await db
      .insert(cohorts)
      .values([...distinctDeptLevel.values()].map((d) => ({ departmentId: d.deptId, level: d.level, session: upload.session })))
      .onConflictDoNothing();
    const after = await db
      .select({ id: cohorts.id, departmentId: cohorts.departmentId, level: cohorts.level })
      .from(cohorts)
      .where(eq(cohorts.session, upload.session));
    for (const c of after) {
      if (!beforeIds.has(c.id)) result.cohortsCreated++;
      cohortIdByKey.set(`${c.departmentId}|${c.level}`, c.id);
    }
  }

  // Dedupe by matric (a carryover student can appear in more than one sheet).
  // Postgres rejects the same conflict target twice in one ON CONFLICT DO
  // UPDATE, so collapse to the last occurrence before upserting.
  const byMatric = new Map<string, Committable>();
  for (const c of committable) byMatric.set(c.matricNo, c);
  const uniqueStudents = [...byMatric.values()];

  // ── Students: upsert all by matric in one batch (never clobber clerk link) ─
  const matrics = uniqueStudents.map((c) => c.matricNo);
  const preexisting = matrics.length
    ? await db.select({ matricNo: students.matricNo }).from(students).where(inArray(students.matricNo, matrics))
    : [];
  const preexistingSet = new Set(preexisting.map((s) => s.matricNo));

  const studentIdByMatric = new Map<string, string>();
  if (uniqueStudents.length > 0) {
    const upserted = await db
      .insert(students)
      .values(
        uniqueStudents.map((c) => ({
          matricNo: c.matricNo,
          name: c.name,
          level: c.level,
          departmentId: c.deptId,
          cohortId: cohortIdByKey.get(`${c.deptId}|${c.level}`)!,
        })),
      )
      .onConflictDoUpdate({
        target: students.matricNo,
        set: {
          name: sql`excluded.name`,
          level: sql`excluded.level`,
          departmentId: sql`excluded.department_id`,
          cohortId: sql`excluded.cohort_id`,
        },
      })
      .returning({ id: students.id, matricNo: students.matricNo });
    for (const s of upserted) studentIdByMatric.set(s.matricNo, s.id);
    result.studentsCreated = upserted.filter((s) => !preexistingSet.has(s.matricNo)).length;
    result.studentsUpdated = upserted.filter((s) => preexistingSet.has(s.matricNo)).length;
  }

  // ── Course lists per (dept, level) for the semester, in one query ─────────
  const deptIds = [...new Set(committable.map((c) => c.deptId))];
  const courseRows = deptIds.length
    ? await db
        .select({ id: courses.id, departmentId: courses.departmentId, level: courses.level })
        .from(courses)
        .where(and(inArray(courses.departmentId, deptIds), eq(courses.semester, upload.semester)))
    : [];
  const courseIdsByKey = new Map<string, string[]>();
  for (const c of courseRows) {
    const key = `${c.departmentId}|${c.level}`;
    (courseIdsByKey.get(key) ?? courseIdsByKey.set(key, []).get(key)!).push(c.id);
  }

  // ── Enrolments: student × their cohort's courses, one batched insert ──────
  const enrolmentValues = uniqueStudents.flatMap((c) => {
    const studentId = studentIdByMatric.get(c.matricNo);
    const courseIds = courseIdsByKey.get(`${c.deptId}|${c.level}`) ?? [];
    if (!studentId) return [];
    return courseIds.map((courseId) => ({ studentId, courseId, session: upload.session, semester: upload.semester }));
  });
  if (enrolmentValues.length > 0) {
    const inserted = await db
      .insert(enrolments)
      .values(enrolmentValues)
      .onConflictDoNothing()
      .returning({ id: enrolments.id });
    result.enrolmentsCreated = inserted.length;
  }

  await db
    .update(workbookUploads)
    .set({ status: "committed" })
    .where(eq(workbookUploads.id, uploadId));

  await logAudit(db, {
    actorClerkUserId: upload.uploadedBy,
    action: "workbook.committed",
    targetType: "workbook_upload",
    targetId: uploadId,
    metadata: { phase: "identity", ...result },
  });

  return result;
}

async function departmentIdMap(db: Db, collegeId: string) {
  const { departments } = await import("@/db/schema");
  const rows = await db
    .select({ id: departments.id, code: departments.code })
    .from(departments)
    .where(eq(departments.collegeId, collegeId));
  return new Map(rows.map((r) => [r.code, r.id]));
}

/** Full parse-time issue list for the review screen (flagged rows only). */
export async function flaggedRows(db: Db, uploadId: string) {
  const rows = await db
    .select()
    .from(uploadRows)
    .where(eq(uploadRows.uploadId, uploadId));
  return rows.filter((r) => r.issues.length > 0);
}

export type { CollegeConfig, ParsedRow };
