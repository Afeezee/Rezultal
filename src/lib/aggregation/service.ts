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
import { UNIVERSITY_SCOPE_ID } from "@/db/schema/analytics";
import type { Grade } from "@/lib/grading";
import { computeAggregate, type ScoreDatum } from "./compute";

export type AggregateScope = "course" | "cohort" | "department" | "college" | "university";

interface ScopeArgs {
  scopeType: AggregateScope;
  scopeId: string;
  session: string;
  semester: "first" | "second";
}

/** Gather PUBLISHED scores within a scope. */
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
      rows = await base.where(and(eq(enrolments.courseId, args.scopeId), sess, sem, published));
      break;
    case "cohort":
      rows = await base
        .innerJoin(students, eq(students.id, enrolments.studentId))
        .where(and(eq(students.cohortId, args.scopeId), sess, sem, published));
      break;
    case "department":
      rows = await base
        .innerJoin(courses, eq(courses.id, enrolments.courseId))
        .where(and(eq(courses.departmentId, args.scopeId), sess, sem, published));
      break;
    case "college":
      rows = await base
        .innerJoin(courses, eq(courses.id, enrolments.courseId))
        .innerJoin(departments, eq(departments.id, courses.departmentId))
        .where(and(eq(departments.collegeId, args.scopeId), sess, sem, published));
      break;
    case "university":
      rows = await base.where(and(sess, sem, published));
      break;
  }
  return rows
    .filter((r) => r.totalScore != null && r.grade != null)
    .map((r) => ({ totalScore: Number(r.totalScore), grade: r.grade as Grade }));
}

/** Recompute + upsert one aggregate scope; mark its cached insight stale. */
export async function recomputeAggregate(db: Db, args: ScopeArgs) {
  const stats = computeAggregate(await gatherScores(db, args));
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
      target: [aggregates.scopeType, aggregates.scopeId, aggregates.session, aggregates.semester],
      set: {
        meanScore: stats.meanScore?.toString() ?? null,
        passRate: stats.passRate?.toString() ?? null,
        gradeDistribution: stats.gradeDistribution,
        computedAt: sql`now()`,
      },
    });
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

/** Recompute every scope affected by a course offering's results changing. */
export async function recomputeForCourse(
  db: Db,
  courseId: string,
  session: string,
  semester: "first" | "second",
) {
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) return;
  const [dept] = await db.select().from(departments).where(eq(departments.id, course.departmentId)).limit(1);

  await recomputeAggregate(db, { scopeType: "course", scopeId: courseId, session, semester });
  await recomputeAggregate(db, { scopeType: "department", scopeId: course.departmentId, session, semester });
  if (dept) {
    await recomputeAggregate(db, { scopeType: "college", scopeId: dept.collegeId, session, semester });
  }
  await recomputeAggregate(db, { scopeType: "university", scopeId: UNIVERSITY_SCOPE_ID, session, semester });

  // Each distinct cohort among the offering's students.
  const cohortRows = await db
    .selectDistinct({ cohortId: students.cohortId })
    .from(enrolments)
    .innerJoin(students, eq(students.id, enrolments.studentId))
    .where(and(eq(enrolments.courseId, courseId), eq(enrolments.session, session), eq(enrolments.semester, semester)));
  for (const c of cohortRows) {
    await recomputeAggregate(db, { scopeType: "cohort", scopeId: c.cohortId, session, semester });
  }
}
