import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"] });

/**
 * Audit-time helper: pick one stale insight and regenerate it through the real
 * code path, so we know the configured LLM works end to end. Prints the model,
 * timing, and a sample of the produced text.
 */
async function main() {
  // Import lazily so env is loaded before `db/index.ts` reads process.env.
  const { db } = await import("@/db");
  const { generateInsight } = await import("@/lib/llm/insights");

  const sql = neon(process.env.DATABASE_URL!);
  const [row] = await sql`
    select scope_type, scope_id, session, semester
    from llm_insights
    where stale = true
    limit 1
  `;
  if (!row) {
    console.log("(no stale insights to regenerate)");
    return;
  }
  console.log(
    "model:",
    process.env.GROQ_MODEL,
    "scope:",
    row.scope_type,
    row.session,
    row.semester,
  );

  const t0 = Date.now();
  const text = await generateInsight(db, {
    scopeType: row.scope_type as never,
    scopeId: row.scope_id as string,
    session: row.session as string,
    semester: row.semester as "first" | "second",
  });
  console.log(`elapsed: ${Date.now() - t0}ms`);
  console.log("text:", text?.slice(0, 300));

  const [after] = await sql`
    select model_used, stale
    from llm_insights
    where scope_type = ${row.scope_type}
      and scope_id = ${row.scope_id}
      and session = ${row.session}
      and semester = ${row.semester}
  `;
  console.log("stored:", after);
}

main().catch((e) => {
  console.error("✗ audit-llm failed:", e.message);
  process.exit(1);
});
