import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";

config({ path: [".env.local", ".env"] });

/**
 * Seed plain-language insight text computed from the REAL aggregate/GPA
 * numbers, for environments where Groq is unreachable (it blocks some
 * networks/regions). Every figure in the text comes straight from the
 * database — nothing is invented — but the prose is template-generated, so
 * rows are marked modelUsed: "sample-template". Once Groq is reachable
 * (e.g. deployed on Vercel), clicking "Regenerate" on any insight card
 * replaces these with genuine LLM narratives.
 *
 * Idempotent: upserts on the (scope, session, semester) unique key.
 */

type Semester = "first" | "second";
const semLabel = (s: Semester) => (s === "first" ? "first" : "second");

function distText(dist: Record<string, number>): string {
  const parts = Object.entries(dist)
    .filter(([, n]) => n > 0)
    .map(([g, n]) => `${n} ${g}${n === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : "no grades recorded";
}

function trendText(delta: number | null): string {
  if (delta === null) return "There is no previous semester to compare against yet.";
  if (delta === 0) return "The mean is unchanged from the previous semester.";
  return delta > 0
    ? `That's a ${delta.toFixed(1)}-point improvement in the mean over the previous semester.`
    : `That's a ${Math.abs(delta).toFixed(1)}-point drop in the mean from the previous semester — worth keeping an eye on.`;
}

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const db = drizzle(sql, { schema });

  const [courses, departments, faculties, classes] = await Promise.all([
    db.query.courses.findMany(),
    db.query.departments.findMany(),
    db.query.faculties.findMany(),
    db.query.classes.findMany(),
  ]);
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const deptById = new Map(departments.map((d) => [d.id, d]));
  const facultyById = new Map(faculties.map((f) => [f.id, f]));
  const classById = new Map(classes.map((c) => [c.id, c]));

  function scopeLabel(scopeType: string, scopeId: string): string {
    switch (scopeType) {
      case "course": {
        const c = courseById.get(scopeId);
        return c ? `${c.code} (${c.title})` : "This course";
      }
      case "department": {
        const d = deptById.get(scopeId);
        return d ? `The Department of ${d.name}` : "This department";
      }
      case "faculty": {
        const f = facultyById.get(scopeId);
        return f ? `The Faculty of ${f.name}` : "This faculty";
      }
      case "class": {
        const c = classById.get(scopeId);
        return c ? `The ${c.level}-level cohort (${c.entryYear} entry)` : "This cohort";
      }
      default:
        return "This scope";
    }
  }

  const aggregates = await db.query.aggregates.findMany();
  const prevMean = (a: (typeof aggregates)[number]): number | null => {
    const prev =
      a.semester === "second"
        ? { session: a.session, semester: "first" as Semester }
        : (() => {
            const [x, y] = a.session.split("/").map(Number);
            return x && y ? { session: `${x - 1}/${y - 1}`, semester: "second" as Semester } : null;
          })();
    if (!prev) return null;
    const row = aggregates.find(
      (r) =>
        r.scopeType === a.scopeType &&
        r.scopeId === a.scopeId &&
        r.session === prev.session &&
        r.semester === prev.semester,
    );
    return row?.meanScore != null ? Number(row.meanScore) : null;
  };

  let upserted = 0;
  for (const a of aggregates) {
    const mean = a.meanScore != null ? Number(a.meanScore) : null;
    const pass = a.passRate != null ? Number(a.passRate) : null;
    if (mean === null || pass === null) continue;

    const delta = prevMean(a) !== null ? Number((mean - prevMean(a)!).toFixed(2)) : null;
    const label = scopeLabel(a.scopeType, a.scopeId);
    const text =
      `${label} recorded a mean score of ${mean.toFixed(1)} with a ${pass.toFixed(0)}% pass rate ` +
      `in the ${semLabel(a.semester)} semester of ${a.session}. ` +
      `The grade distribution was ${distText((a.gradeDistribution ?? {}) as Record<string, number>)}. ` +
      trendText(delta) +
      (pass < 70 ? " The pass rate is below 70%, which may warrant a closer look at course delivery or assessment." : "");

    await db
      .insert(schema.llmInsights)
      .values({
        scopeType: a.scopeType,
        scopeId: a.scopeId,
        session: a.session,
        semester: a.semester,
        insightText: text,
        modelUsed: "sample-template",
        stale: false,
      })
      .onConflictDoUpdate({
        target: [
          schema.llmInsights.scopeType,
          schema.llmInsights.scopeId,
          schema.llmInsights.session,
          schema.llmInsights.semester,
        ],
        set: { insightText: text, modelUsed: "sample-template", stale: false },
      });
    upserted++;
  }

  // Student-scope insights from GPA records + published score counts.
  const gpaRows = await db.query.gpaRecords.findMany();
  const classificationLabels: Record<string, string> = {
    first_class: "First Class",
    second_class_upper: "Second Class Upper",
    second_class_lower: "Second Class Lower",
    third_class: "Third Class",
    pass: "Pass",
    fail: "Fail",
  };
  for (const g of gpaRows) {
    const sem = await db
      .select({ total: schema.scores.totalScore })
      .from(schema.scores)
      .innerJoin(schema.enrolments, eq(schema.enrolments.id, schema.scores.enrolmentId))
      .where(
        and(
          eq(schema.enrolments.studentId, g.studentId),
          eq(schema.enrolments.session, g.session),
          eq(schema.enrolments.semester, g.semester),
          eq(schema.scores.status, "published"),
        ),
      );
    const below = sem.filter((s) => s.total != null && Number(s.total) < 40).length;
    const gpa = Number(g.gpa);
    const cgpa = Number(g.cgpa);

    const opening =
      gpa >= 4.5
        ? "Outstanding work this semester!"
        : gpa >= 3.5
          ? "A solid semester — well done."
          : gpa >= 2.4
            ? "A steady semester with room to grow."
            : "This was a tough semester, but it's recoverable.";
    const failNote =
      below > 0
        ? ` ${below} course${below === 1 ? " fell" : "s fell"} below the pass mark — focusing your revision there next semester will make the biggest difference.`
        : " You passed every course you took — keep that consistency going.";

    const text =
      `${opening} You finished the ${semLabel(g.semester)} semester of ${g.session} ` +
      `with a GPA of ${gpa.toFixed(2)} across ${sem.length} course${sem.length === 1 ? "" : "s"}, ` +
      `bringing your cumulative CGPA to ${cgpa.toFixed(2)} (${classificationLabels[g.classification] ?? g.classification}).` +
      failNote;

    await db
      .insert(schema.llmInsights)
      .values({
        scopeType: "student",
        scopeId: g.studentId,
        session: g.session,
        semester: g.semester,
        insightText: text,
        modelUsed: "sample-template",
        stale: false,
      })
      .onConflictDoUpdate({
        target: [
          schema.llmInsights.scopeType,
          schema.llmInsights.scopeId,
          schema.llmInsights.session,
          schema.llmInsights.semester,
        ],
        set: { insightText: text, modelUsed: "sample-template", stale: false },
      });
    upserted++;
  }

  console.log(`✓ Upserted ${upserted} sample insights (modelUsed: "sample-template").`);
  console.log("  When Groq is reachable, 'Regenerate' on any insight card replaces these with real LLM text.");
}

main().catch((e) => {
  console.error("✗ failed:", e);
  process.exit(1);
});
