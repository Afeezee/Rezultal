import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  aggregates,
  courses,
  departments,
  enrolments,
  llmInsights,
  scores,
  students,
} from "@/db/schema";
import type { Grade } from "@/lib/grading";
import { computeAggregate, type ScoreDatum } from "./compute";

export type AggregateScope = "course" | "class" | "department" | "faculty";

interface ScopeArgs {
  scopeType: AggregateScope;
  scopeId: string;
  session: string;
  semester: "first" | "second";
}

/** Gather the PUBLISHED scores that fall within a scope. */
async function gatherScores(db: Db, args: ScopeArgs): Promise<ScoreDatum[]> {
  const base = db
    .select({ totalScore: scores.totalScore, grade: scores.grade })
    .from(scores)
    .innerJoin(enrolments, eq(enrolments.id, scores.enrolmentId));

  const published = eq(scores.status, "published");
  const sess = eq(enrolments.session, args.session);
  const sem = eq(enrolments.semester, args.semester);

  let rows: { totalScore: string | null; grade: string | null }[];
  switch (args.scopeType) {
    case "course":
      rows = await base.where(
        and(eq(enrolments.courseId, args.scopeId), sess, sem, published),
      );
      break;
    case "class":
      rows = await base
        .innerJoin(students, eq(students.id, enrolments.studentId))
        .where(and(eq(students.classId, args.scopeId), sess, sem, published));
      break;
    case "department":
      rows = await base
        .innerJoin(courses, eq(courses.id, enrolments.courseId))
        .where(and(eq(courses.departmentId, args.scopeId), sess, sem, published));
      break;
    case "faculty":
      rows = await base
        .innerJoin(courses, eq(courses.id, enrolments.courseId))
        .innerJoin(departments, eq(departments.id, courses.departmentId))
        .where(and(eq(departments.facultyId, args.scopeId), sess, sem, published));
      break;
  }

  return rows
    .filter((r) => r.totalScore != null && r.grade != null)
    .map((r) => ({ totalScore: Number(r.totalScore), grade: r.grade as Grade }));
}

/**
 * Recompute one aggregate scope and upsert it. Marks the matching llm_insights
 * row stale so its narrative is regenerated lazily (never on page render).
 */
export async function recomputeAggregate(db: Db, args: ScopeArgs) {
  const data = await gatherScores(db, args);
  const stats = computeAggregate(data);

  await db
    .insert(aggregates)
    .values({
      scopeType: args.scopeType,
      scopeId: args.scopeId,
      session: args.session,
      semester: args.semester,
      meanScore: stats.meanScore?.toString() ?? null,
      passRate: stats.passRate?.toString() ?? null,
      gradeDistribution: stats.gradeDistribution,
    })
    .onConflictDoUpdate({
      target: [
        aggregates.scopeType,
        aggregates.scopeId,
        aggregates.session,
        aggregates.semester,
      ],
      set: {
        meanScore: stats.meanScore?.toString() ?? null,
        passRate: stats.passRate?.toString() ?? null,
        gradeDistribution: stats.gradeDistribution,
        computedAt: sql`now()`,
      },
    });

  // Invalidate any cached narrative for this scope.
  await db
    .update(llmInsights)
    .set({ stale: true })
    .where(
      and(
        eq(llmInsights.scopeType, args.scopeType),
        eq(llmInsights.scopeId, args.scopeId),
        eq(llmInsights.session, args.session),
        eq(llmInsights.semester, args.semester),
      ),
    );

  return stats;
}

/**
 * Recompute every scope affected by results changing for a course offering:
 * the course itself, each class whose students sit it, its department, and its
 * faculty.
 */
export async function recomputeForCourse(
  db: Db,
  courseId: string,
  session: string,
  semester: "first" | "second",
) {
  const course = await db.query.courses.findFirst({
    where: eq(courses.id, courseId),
  });
  if (!course) return;

  await recomputeAggregate(db, { scopeType: "course", scopeId: courseId, session, semester });
  await recomputeAggregate(db, {
    scopeType: "department",
    scopeId: course.departmentId,
    session,
    semester,
  });

  const dept = await db.query.departments.findFirst({
    where: eq(departments.id, course.departmentId),
  });
  if (dept) {
    await recomputeAggregate(db, {
      scopeType: "faculty",
      scopeId: dept.facultyId,
      session,
      semester,
    });
  }

  // Each distinct class among the students enrolled in this offering.
  const classRows = await db
    .selectDistinct({ classId: students.classId })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(
      and(
        eq(enrolments.courseId, courseId),
        eq(enrolments.session, session),
        eq(enrolments.semester, semester),
      ),
    );
  for (const c of classRows) {
    await recomputeAggregate(db, {
      scopeType: "class",
      scopeId: c.classId,
      session,
      semester,
    });
  }
}
