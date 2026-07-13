import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import {
  aggregates,
  cohorts,
  colleges,
  courses,
  departments,
  enrolments,
  gpaRecords,
  llmInsights,
  scores,
} from "@/db/schema";
import { UNIVERSITY_SCOPE_ID } from "@/db/schema/analytics";
import { meanDelta } from "@/lib/aggregation/compute";
import { PASS_MARK } from "@/lib/grading";
import { groqChat, groqModel, isGroqConfigured, type ChatMessage } from "./groq";
import { courseInsightPrompt, scopeInsightPrompt, studentInsightPrompt } from "./prompts";

export type InsightScope = "student" | "course" | "cohort" | "department" | "college" | "university";

export interface ScopeRef {
  scopeType: InsightScope;
  scopeId: string;
  session: string;
  semester: "first" | "second";
}

function previousSemester(session: string, semester: "first" | "second") {
  if (semester === "second") return { session, semester: "first" as const };
  const [a, b] = session.split("/").map(Number);
  if (!a || !b) return null;
  return { session: `${a - 1}/${b - 1}`, semester: "second" as const };
}

export async function getCachedInsight(db: Db, ref: ScopeRef) {
  return db.query.llmInsights.findFirst({
    where: and(
      eq(llmInsights.scopeType, ref.scopeType),
      eq(llmInsights.scopeId, ref.scopeId),
      eq(llmInsights.session, ref.session),
      eq(llmInsights.semester, ref.semester),
    ),
  });
}

async function aggregateMean(db: Db, ref: ScopeRef): Promise<number | null> {
  const row = await db.query.aggregates.findFirst({
    where: and(
      eq(aggregates.scopeType, ref.scopeType),
      eq(aggregates.scopeId, ref.scopeId),
      eq(aggregates.session, ref.session),
      eq(aggregates.semester, ref.semester),
    ),
  });
  return row?.meanScore != null ? Number(row.meanScore) : null;
}

async function scopeLabel(db: Db, scope: InsightScope, id: string): Promise<string> {
  if (scope === "department") {
    const d = await db.query.departments.findFirst({ where: eq(departments.id, id) });
    return d ? `Department of ${d.name}` : "Department";
  }
  if (scope === "college") {
    const c = await db.query.colleges.findFirst({ where: eq(colleges.id, id) });
    return c ? c.name : "College";
  }
  if (scope === "cohort") {
    const c = await db.query.cohorts.findFirst({ where: eq(cohorts.id, id) });
    return c ? `${c.level}L cohort (${c.session})` : "Cohort";
  }
  if (scope === "university") return "The University";
  return "Scope";
}

async function buildMessages(db: Db, ref: ScopeRef): Promise<ChatMessage[] | null> {
  if (ref.scopeType === "student") {
    const gpa = await db.query.gpaRecords.findFirst({
      where: and(
        eq(gpaRecords.studentId, ref.scopeId),
        eq(gpaRecords.session, ref.session),
        eq(gpaRecords.semester, ref.semester),
      ),
    });
    if (!gpa) return null;
    const sem = await db
      .select({ total: scores.totalScore })
      .from(scores)
      .innerJoin(enrolments, eq(enrolments.id, scores.enrolmentId))
      .where(
        and(
          eq(enrolments.studentId, ref.scopeId),
          eq(enrolments.session, ref.session),
          eq(enrolments.semester, ref.semester),
          eq(scores.status, "published"),
        ),
      );
    const coursesBelowPass = sem.filter((s) => s.total != null && Number(s.total) < PASS_MARK).length;
    return studentInsightPrompt({
      session: ref.session,
      semester: ref.semester,
      gpa: Number(gpa.gpa),
      cgpa: Number(gpa.cgpa),
      classification: gpa.classification,
      coursesTaken: sem.length,
      coursesBelowPass,
    });
  }

  const agg = await db.query.aggregates.findFirst({
    where: and(
      eq(aggregates.scopeType, ref.scopeType),
      eq(aggregates.scopeId, ref.scopeId),
      eq(aggregates.session, ref.session),
      eq(aggregates.semester, ref.semester),
    ),
  });
  if (!agg) return null;

  const prev = previousSemester(ref.session, ref.semester);
  const prevMean = prev ? await aggregateMean(db, { ...ref, ...prev }) : null;
  const common = {
    session: ref.session,
    semester: ref.semester,
    meanScore: agg.meanScore != null ? Number(agg.meanScore) : null,
    passRate: agg.passRate != null ? Number(agg.passRate) : null,
    gradeDistribution: (agg.gradeDistribution ?? {}) as Record<string, number>,
    trendDelta: meanDelta(agg.meanScore != null ? Number(agg.meanScore) : null, prevMean),
  };

  if (ref.scopeType === "course") {
    const course = await db.query.courses.findFirst({ where: eq(courses.id, ref.scopeId) });
    if (!course) return null;
    return courseInsightPrompt({ ...common, courseCode: course.code, courseTitle: course.title });
  }
  return scopeInsightPrompt({ ...common, scopeLabel: await scopeLabel(db, ref.scopeType, ref.scopeId) });
}

/** Generate + cache the insight for a scope. Explicit trigger only. */
export async function generateInsight(db: Db, ref: ScopeRef): Promise<string | null> {
  if (!isGroqConfigured()) return null;
  const messages = await buildMessages(db, ref);
  if (!messages) return null;
  const text = await groqChat(messages);

  await db
    .insert(llmInsights)
    .values({
      scopeType: ref.scopeType,
      scopeId: ref.scopeId,
      session: ref.session,
      semester: ref.semester,
      insightText: text,
      modelUsed: groqModel(),
      stale: false,
    })
    .onConflictDoUpdate({
      target: [llmInsights.scopeType, llmInsights.scopeId, llmInsights.session, llmInsights.semester],
      set: { insightText: text, modelUsed: groqModel(), stale: false, generatedAt: new Date() },
    });
  return text;
}

export async function regenerateStaleInsights(db: Db, limit = 50): Promise<number> {
  const stale = await db.query.llmInsights.findMany({ where: eq(llmInsights.stale, true), limit });
  let done = 0;
  for (const row of stale) {
    try {
      await generateInsight(db, {
        scopeType: row.scopeType,
        scopeId: row.scopeId,
        session: row.session,
        semester: row.semester,
      });
      done++;
    } catch {
      /* leave stale; a later run retries */
    }
  }
  return done;
}

export { UNIVERSITY_SCOPE_ID };
