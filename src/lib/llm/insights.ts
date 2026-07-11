import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import {
  aggregates,
  classes,
  courses,
  departments,
  enrolments,
  faculties,
  gpaRecords,
  llmInsights,
  scores,
} from "@/db/schema";
import { meanDelta } from "@/lib/aggregation/compute";
import { PASS_MARK } from "@/lib/grading";
import { groqChat, groqModel, isGroqConfigured } from "./groq";
import {
  courseInsightPrompt,
  scopeInsightPrompt,
  studentInsightPrompt,
} from "./prompts";
import type { ChatMessage } from "./groq";

export type InsightScope =
  | "student"
  | "course"
  | "class"
  | "department"
  | "faculty";

export interface ScopeRef {
  scopeType: InsightScope;
  scopeId: string;
  session: string;
  semester: "first" | "second";
}

/** The prior semester for trend comparison. */
function previousSemester(session: string, semester: "first" | "second") {
  if (semester === "second") return { session, semester: "first" as const };
  const [a, b] = session.split("/").map(Number);
  if (!a || !b) return null;
  return { session: `${a - 1}/${b - 1}`, semester: "second" as const };
}

/** Cached insight text, or null. Never triggers generation (safe for render). */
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
    const coursesBelowPass = sem.filter(
      (s) => s.total != null && Number(s.total) < PASS_MARK,
    ).length;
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
  const prevMean = prev
    ? await aggregateMean(db, { ...ref, ...prev })
    : null;
  const common = {
    session: ref.session,
    semester: ref.semester,
    meanScore: agg.meanScore != null ? Number(agg.meanScore) : null,
    passRate: agg.passRate != null ? Number(agg.passRate) : null,
    gradeDistribution: (agg.gradeDistribution ?? {}) as Record<string, number>,
    trendDelta: meanDelta(
      agg.meanScore != null ? Number(agg.meanScore) : null,
      prevMean,
    ),
  };

  if (ref.scopeType === "course") {
    const course = await db.query.courses.findFirst({
      where: eq(courses.id, ref.scopeId),
    });
    if (!course) return null;
    return courseInsightPrompt({
      ...common,
      courseCode: course.code,
      courseTitle: course.title,
    });
  }

  const label = await scopeLabel(db, ref.scopeType, ref.scopeId);
  return scopeInsightPrompt({ ...common, scopeLabel: label });
}

async function scopeLabel(db: Db, scope: InsightScope, id: string): Promise<string> {
  if (scope === "department") {
    const d = await db.query.departments.findFirst({ where: eq(departments.id, id) });
    return d ? `Department of ${d.name}` : "Department";
  }
  if (scope === "faculty") {
    const f = await db.query.faculties.findFirst({ where: eq(faculties.id, id) });
    return f ? `Faculty of ${f.name}` : "Faculty";
  }
  if (scope === "class") {
    const c = await db.query.classes.findFirst({ where: eq(classes.id, id) });
    return c ? `${c.level} Level cohort (${c.entryYear} entry)` : "Class";
  }
  return "Scope";
}

/**
 * Generate (or regenerate) and cache the insight for a scope. Call from a
 * queued job / explicit trigger — NEVER inline in a page render. Returns the
 * text, or null if there's no data or Groq isn't configured.
 */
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
      target: [
        llmInsights.scopeType,
        llmInsights.scopeId,
        llmInsights.session,
        llmInsights.semester,
      ],
      set: {
        insightText: text,
        modelUsed: groqModel(),
        stale: false,
        generatedAt: new Date(),
      },
    });

  return text;
}

/** Regenerate all stale insights (for a queued worker). Returns count done. */
export async function regenerateStaleInsights(db: Db, limit = 20): Promise<number> {
  const stale = await db.query.llmInsights.findMany({
    where: eq(llmInsights.stale, true),
    limit,
  });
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
      // leave stale; a later run retries
    }
  }
  return done;
}
