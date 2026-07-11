import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, gpaRecords, scores, students } from "@/db/schema";
import { PASS_MARK } from "@/lib/grading";
import { assessAtRisk, type AtRiskAssessment, type CgpaPoint } from "./rules";

function semesterOrder(s: string): number {
  return s === "first" ? 0 : 1;
}

async function cgpaHistory(db: Db, studentId: string): Promise<CgpaPoint[]> {
  const rows = await db.query.gpaRecords.findMany({
    where: eq(gpaRecords.studentId, studentId),
  });
  return rows
    .map((r) => ({ session: r.session, semester: r.semester, cgpa: Number(r.cgpa) }))
    .sort((a, b) =>
      a.session === b.session
        ? semesterOrder(a.semester) - semesterOrder(b.semester)
        : a.session < b.session
          ? -1
          : 1,
    );
}

async function coursesBelowPassCount(
  db: Db,
  studentId: string,
  session: string,
  semester: "first" | "second",
): Promise<number> {
  const rows = await db
    .select({ totalScore: scores.totalScore })
    .from(scores)
    .innerJoin(enrolments, eq(enrolments.id, scores.enrolmentId))
    .where(
      and(
        eq(enrolments.studentId, studentId),
        eq(enrolments.session, session),
        eq(enrolments.semester, semester),
        eq(scores.status, "published"),
      ),
    );
  return rows.filter((r) => r.totalScore != null && Number(r.totalScore) < PASS_MARK).length;
}

export interface AtRiskStudentEntry {
  studentId: string;
  matricNo: string;
  assessment: AtRiskAssessment;
}

/** Assess a single student for a given session/semester. */
export async function assessStudentAtRisk(
  db: Db,
  studentId: string,
  session: string,
  semester: "first" | "second",
): Promise<AtRiskAssessment> {
  const [history, fails] = await Promise.all([
    cgpaHistory(db, studentId),
    coursesBelowPassCount(db, studentId, session, semester),
  ]);
  return assessAtRisk({ cgpaHistory: history, coursesBelowPass: fails });
}

/** Assess every student in a department, returning only those flagged. */
export async function listAtRiskInDepartment(
  db: Db,
  departmentId: string,
  session: string,
  semester: "first" | "second",
): Promise<AtRiskStudentEntry[]> {
  const roster = await db.query.students.findMany({
    where: eq(students.departmentId, departmentId),
  });

  const out: AtRiskStudentEntry[] = [];
  for (const s of roster) {
    const assessment = await assessStudentAtRisk(db, s.id, session, semester);
    if (assessment.atRisk) {
      out.push({ studentId: s.id, matricNo: s.matricNo, assessment });
    }
  }
  return out;
}
