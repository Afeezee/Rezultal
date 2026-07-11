import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { courses, enrolments, gpaRecords, scores } from "@/db/schema";
import {
  classify,
  computeGpa,
  gradedFromScore,
  type GradedCourse,
} from "@/lib/grading";

type SemesterKey = `${string}__${"first" | "second"}`;

function semesterOrder(semester: string): number {
  return semester === "first" ? 0 : 1;
}

/**
 * Recompute every gpa_records row for a student from their PUBLISHED scores.
 * Per-semester GPA plus running cumulative CGPA + classification. Deterministic;
 * uses only the unit-tested calc engine.
 */
export async function recomputeStudentGpa(db: Db, studentId: string) {
  const rows = await db
    .select({
      session: enrolments.session,
      semester: enrolments.semester,
      creditUnits: courses.creditUnits,
      totalScore: scores.totalScore,
    })
    .from(scores)
    .innerJoin(enrolments, eq(enrolments.id, scores.enrolmentId))
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .where(and(eq(enrolments.studentId, studentId), eq(scores.status, "published")));

  // Group courses by (session, semester).
  const groups = new Map<
    SemesterKey,
    { session: string; semester: "first" | "second"; courses: GradedCourse[] }
  >();
  for (const r of rows) {
    if (r.totalScore == null) continue;
    const key: SemesterKey = `${r.session}__${r.semester}`;
    const g =
      groups.get(key) ??
      { session: r.session, semester: r.semester, courses: [] };
    g.courses.push(gradedFromScore(r.creditUnits, Number(r.totalScore)));
    groups.set(key, g);
  }

  // Chronological order for cumulative CGPA.
  const ordered = [...groups.values()].sort((a, b) =>
    a.session === b.session
      ? semesterOrder(a.semester) - semesterOrder(b.semester)
      : a.session < b.session
        ? -1
        : 1,
  );

  const cumulative: GradedCourse[] = [];
  for (const g of ordered) {
    cumulative.push(...g.courses);
    const gpa = computeGpa(g.courses);
    const cgpa = computeGpa(cumulative);
    const classification = classify(cgpa);

    await db
      .insert(gpaRecords)
      .values({
        studentId,
        session: g.session,
        semester: g.semester,
        gpa: gpa.toString(),
        cgpa: cgpa.toString(),
        classification,
      })
      .onConflictDoUpdate({
        target: [gpaRecords.studentId, gpaRecords.session, gpaRecords.semester],
        set: { gpa: gpa.toString(), cgpa: cgpa.toString(), classification },
      });
  }

  return { semesters: ordered.length };
}
