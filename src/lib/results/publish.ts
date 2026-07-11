import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, llmInsights, scores } from "@/db/schema";
import { recomputeForCourse } from "@/lib/aggregation/service";
import { notifyResultRelease } from "@/lib/email/notify";
import { recomputeStudentGpa } from "./gpa";

export interface PublishResult {
  published: number;
  studentsRecomputed: number;
  notified: number;
}

/**
 * Publish a course offering's validated scores and run the full downstream
 * pipeline: flip `validated` → `published`, recompute each affected student's
 * GPA/CGPA, recompute course/class/department/faculty aggregates (which marks
 * insights stale), and send result-release notifications.
 *
 * Runs with the owner client (trusted server-side work across students).
 */
export async function publishCourseResults(
  db: Db,
  args: { courseId: string; session: string; semester: "first" | "second" },
): Promise<PublishResult> {
  const offering = await db
    .select({ id: enrolments.id, studentId: enrolments.studentId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.courseId, args.courseId),
        eq(enrolments.session, args.session),
        eq(enrolments.semester, args.semester),
      ),
    );
  const enrolmentIds = offering.map((e) => e.id);
  if (enrolmentIds.length === 0) {
    return { published: 0, studentsRecomputed: 0, notified: 0 };
  }

  const published = await db
    .update(scores)
    .set({ status: "published" })
    .where(and(inArray(scores.enrolmentId, enrolmentIds), eq(scores.status, "validated")))
    .returning({ enrolmentId: scores.enrolmentId });

  const publishedEnrolmentIds = new Set(published.map((p) => p.enrolmentId));
  const affectedStudents = [
    ...new Set(
      offering
        .filter((e) => publishedEnrolmentIds.has(e.id))
        .map((e) => e.studentId),
    ),
  ];

  for (const studentId of affectedStudents) {
    await recomputeStudentGpa(db, studentId);
    // Invalidate any cached personal insight for the semester just published
    // (mirrors how recomputeAggregate marks course/class/dept/faculty insights
    // stale). No-op if no insight has been generated for this student yet.
    await db
      .update(llmInsights)
      .set({ stale: true })
      .where(
        and(
          eq(llmInsights.scopeType, "student"),
          eq(llmInsights.scopeId, studentId),
          eq(llmInsights.session, args.session),
          eq(llmInsights.semester, args.semester),
        ),
      );
  }

  await recomputeForCourse(db, args.courseId, args.session, args.semester);

  let notified = 0;
  for (const studentId of affectedStudents) {
    const ok = await notifyResultRelease(db, {
      studentId,
      session: args.session,
      semester: args.semester,
    });
    if (ok) notified++;
  }

  return {
    published: published.length,
    studentsRecomputed: affectedStudents.length,
    notified,
  };
}
