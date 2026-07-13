import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { enrolments, llmInsights, scores } from "@/db/schema";
import { recomputeForCourse } from "@/lib/aggregation/service";
import { notifyResultRelease } from "@/lib/email/notify";
import { logAudit } from "@/lib/audit";
import { generateInsight } from "@/lib/llm/insights";
import { recomputeStudentGpa } from "./gpa";

export interface PublishResult {
  published: number;
  studentsRecomputed: number;
  notified: number;
  insightGenerated: boolean;
}

/**
 * Publish a course offering's validated scores and run the full downstream
 * pipeline: flip validated → published, recompute each affected student's
 * GPA/CGPA, recompute aggregates at every scope (which marks insights stale),
 * and send result-release notifications. Owner client (trusted cross-student).
 */
export async function publishCourseResults(
  db: Db,
  args: { courseId: string; session: string; semester: "first" | "second"; actorClerkUserId: string },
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
    return {
      published: 0,
      studentsRecomputed: 0,
      notified: 0,
      insightGenerated: false,
    };
  }

  const published = await db
    .update(scores)
    .set({ status: "published" })
    .where(and(inArray(scores.enrolmentId, enrolmentIds), eq(scores.status, "validated")))
    .returning({ enrolmentId: scores.enrolmentId });

  const publishedIds = new Set(published.map((p) => p.enrolmentId));
  const affected = [...new Set(offering.filter((e) => publishedIds.has(e.id)).map((e) => e.studentId))];

  for (const studentId of affected) {
    await recomputeStudentGpa(db, studentId);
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

  // Best-effort course insight generation: publish should never fail just
  // because the LLM is unavailable, but when it is configured we want the
  // lecturer to see the insight immediately after publish.
  let insightGenerated = false;
  try {
    insightGenerated =
      (await generateInsight(db, {
        scopeType: "course",
        scopeId: args.courseId,
        session: args.session,
        semester: args.semester,
      })) != null;
  } catch {
    insightGenerated = false;
  }

  let notified = 0;
  for (const studentId of affected) {
    if (await notifyResultRelease(db, { studentId, session: args.session, semester: args.semester })) {
      notified++;
    }
  }

  await logAudit(db, {
    actorClerkUserId: args.actorClerkUserId,
    action: "results.published",
    targetType: "course",
    targetId: args.courseId,
    metadata: {
      session: args.session,
      semester: args.semester,
      published: published.length,
      students: affected.length,
      insightGenerated,
    },
  });

  return {
    published: published.length,
    studentsRecomputed: affected.length,
    notified,
    insightGenerated,
  };
}
