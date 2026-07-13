import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, gpaRecords, scores, students } from "@/db/schema";
import { PASS_MARK } from "@/lib/grading";
import { assessAtRisk, type AtRiskAssessment, type CgpaPoint } from "./rules";

const semOrder = (s: string) => (s === "first" ? 0 : 1);

async function cgpaHistory(db: Db, studentId: string): Promise<CgpaPoint[]> {
  const rows = await db.query.gpaRecords.findMany({ where: eq(gpaRecords.studentId, studentId) });
  return rows
    .map((r) => ({ session: r.session, semester: r.semester, cgpa: Number(r.cgpa) }))
    .sort((a, b) =>
      a.session === b.session ? semOrder(a.semester) - semOrder(b.semester) : a.session < b.session ? -1 : 1,
    );
}

async function coursesBelowPass(db: Db, studentId: string, session: string, semester: "first" | "second") {
  const rows = await db
    .select({ total: scores.totalScore })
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
  return rows.filter((r) => r.total != null && Number(r.total) < PASS_MARK).length;
}

export interface AtRiskEntry {
  studentId: string;
  matricNo: string;
  name: string;
  assessment: AtRiskAssessment;
}

export async function listAtRiskInDepartment(
  db: Db,
  departmentId: string,
  session: string,
  semester: "first" | "second",
): Promise<AtRiskEntry[]> {
  const roster = await db.query.students.findMany({ where: eq(students.departmentId, departmentId) });
  const out: AtRiskEntry[] = [];
  for (const s of roster) {
    const [history, fails] = await Promise.all([
      cgpaHistory(db, s.id),
      coursesBelowPass(db, s.id, session, semester),
    ]);
    const assessment = assessAtRisk({ cgpaHistory: history, coursesBelowPass: fails });
    if (assessment.atRisk) out.push({ studentId: s.id, matricNo: s.matricNo, name: s.name, assessment });
  }
  return out;
}
