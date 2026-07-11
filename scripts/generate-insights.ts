import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import type { Db } from "@/db";
import { generateInsight, regenerateStaleInsights } from "@/lib/llm/insights";

config({ path: [".env.local", ".env"] });

/**
 * Populate llm_insights for every existing aggregate scope and every
 * student-semester with a GPA record, so dashboards show sample insights
 * without anyone having to click "Generate" first. Also refreshes anything
 * marked stale. Idempotent — regenerating just overwrites the cached text.
 *
 * Run with: node --conditions=react-server --import tsx scripts/generate-insights.ts
 */
async function main() {
  if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY.includes("...")) {
    console.error("✗ GROQ_API_KEY is unset or a placeholder — cannot generate insights.");
    process.exit(1);
  }

  const sql = neon(process.env.DATABASE_URL!);
  const db = drizzle(sql, { schema }) as unknown as Db;

  let done = 0;
  let failed = 0;

  // 1. Every aggregate row (course/class/department/faculty scopes).
  const aggregates = await db.query.aggregates.findMany();
  for (const agg of aggregates) {
    try {
      const text = await generateInsight(db, {
        scopeType: agg.scopeType as "course" | "class" | "department" | "faculty",
        scopeId: agg.scopeId,
        session: agg.session,
        semester: agg.semester,
      });
      if (text) {
        done++;
        console.log(`✓ ${agg.scopeType} ${agg.session} ${agg.semester}: ${text.slice(0, 70)}…`);
      }
    } catch (e) {
      failed++;
      console.error(`✗ ${agg.scopeType} ${agg.scopeId}: ${(e as Error).message}`);
    }
  }

  // 2. Every student-semester with a GPA record.
  const gpaRows = await db.query.gpaRecords.findMany();
  for (const g of gpaRows) {
    try {
      const text = await generateInsight(db, {
        scopeType: "student",
        scopeId: g.studentId,
        session: g.session,
        semester: g.semester,
      });
      if (text) {
        done++;
        console.log(`✓ student ${g.session} ${g.semester}: ${text.slice(0, 70)}…`);
      }
    } catch (e) {
      failed++;
      console.error(`✗ student ${g.studentId}: ${(e as Error).message}`);
    }
  }

  // 3. Anything else marked stale.
  const refreshed = await regenerateStaleInsights(db, 50);

  console.log(`\n${failed === 0 ? "✓" : "✗"} ${done} generated, ${refreshed} stale refreshed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("✗ generate-insights crashed:", e);
  process.exit(1);
});
