import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { courses, enrolments, gpaRecords, scores } from "@/db/schema";

export interface GpaHistoryPoint {
  session: string;
  semester: "first" | "second";
  gpa: number;
  cgpa: number;
  classification: string;
}

/** A student's GPA/CGPA trend, chronological (oldest first). */
export async function getStudentGpaHistory(
  db: Db,
  studentId: string,
): Promise<GpaHistoryPoint[]> {
  const rows = await db.query.gpaRecords.findMany({
    where: eq(gpaRecords.studentId, studentId),
  });
  return rows
    .map((r) => ({
      session: r.session,
      semester: r.semester,
      gpa: Number(r.gpa),
      cgpa: Number(r.cgpa),
      classification: r.classification,
    }))
    .sort((a, b) =>
      a.session === b.session
        ? (a.semester === "first" ? 0 : 1) - (b.semester === "first" ? 0 : 1)
        : a.session < b.session
          ? -1
          : 1,
    );
}

export interface CourseBreakdownRow {
  courseCode: string;
  courseTitle: string;
  session: string;
  semester: "first" | "second";
  totalScore: number | null;
  grade: string | null;
  status: "draft" | "validated" | "published";
}

/** All of a student's course results (published-visible ones), newest first. */
export async function getStudentCourseBreakdown(
  db: Db,
  studentId: string,
): Promise<CourseBreakdownRow[]> {
  const rows = await db
    .select({
      courseCode: courses.code,
      courseTitle: courses.title,
      session: enrolments.session,
      semester: enrolments.semester,
      totalScore: scores.totalScore,
      grade: scores.grade,
      status: scores.status,
    })
    .from(enrolments)
    .innerJoin(courses, eq(courses.id, enrolments.courseId))
    .innerJoin(scores, eq(scores.enrolmentId, enrolments.id))
    .where(and(eq(enrolments.studentId, studentId), eq(scores.status, "published")))
    .orderBy(desc(enrolments.session));

  return rows.map((r) => ({
    courseCode: r.courseCode,
    courseTitle: r.courseTitle,
    session: r.session,
    semester: r.semester,
    totalScore: r.totalScore != null ? Number(r.totalScore) : null,
    grade: r.grade,
    status: r.status,
  }));
}
