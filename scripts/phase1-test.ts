import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db";
import { ENGINEERING } from "@/lib/parser";
import { createIdentityUpload, commitIdentityUpload } from "@/lib/import/phase1";

config({ path: [".env.local", ".env"] });
neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;
// Batch statements into one round-trip where possible — the commit does many
// sequential queries, and per-statement network latency dominates otherwise.
neonConfig.pipelineConnect = "password";

const FILE = "C:/Users/DELL/Downloads/RACOET TEMPLATE.xlsx";

let passed = 0;
let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  console.log(`  ${ok ? "✓" : "✗"} ${name}  (got ${actual}, want ${expected})`);
  if (ok) passed++;
  else failed++;
}

async function main() {
  if (!existsSync(FILE)) {
    console.log("⊘ RACOET TEMPLATE.xlsx not found — skipping Phase 1 integration test.");
    return;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    // Single pooled connection + manual transaction (the drizzle.transaction()
    // wrapper over a websocket pool stalls on this setup; this pattern is the
    // one the RLS test uses reliably). Everything rolls back at the end.
    const tx = drizzle(client as never, { schema }) as unknown as Db;
    await client.query("begin");
    try {

      // Seed ENG config + a 3-course-per-level first-semester catalogue.
      const [college] = await tx
        .insert(schema.colleges)
        .values({ code: "P1ENG", name: "Phase1 Test Engineering" })
        .returning();
      for (const d of ENGINEERING.departments) {
        const [dept] = await tx
          .insert(schema.departments)
          .values({ collegeId: college.id, code: `P1${d.code}`, name: d.name })
          .returning();
        await tx.insert(schema.collegeDepartmentConfig).values({
          departmentId: dept.id,
          sheetPrefixes: d.sheetPrefixes,
          matricCodes: d.matricCodes,
          deptAliases: d.deptAliases,
        });
        for (const level of [100, 200, 300, 400, 500]) {
          for (let i = 1; i <= 3; i++) {
            await tx.insert(schema.courses).values({
              departmentId: dept.id,
              code: `P1${d.code}${level + i}`,
              title: `test ${level}.${i}`,
              creditUnits: 3,
              level,
              semester: "first",
            });
          }
        }
      }

      console.log("\nParse + review:");
      const { uploadId, summaries } = await createIdentityUpload(tx, {
        collegeId: college.id,
        uploadedBy: "phase1_test",
        session: "2098/2099",
        semester: "first",
        fileName: "RACOET TEMPLATE.xlsx",
        buffer: readFileSync(FILE),
      });
      check("14 sheets summarised", summaries.length, 14);
      check("all sheets resolved a department", summaries.every((s) => s.departmentCode), true);
      const okTotal = summaries.reduce((n, s) => n + s.okRows, 0);
      // Distinct matric count — a carryover student legitimately appears in
      // more than one sheet; the import upserts by matric, so counts are per
      // distinct student, not per row.
      const okRows = (
        await tx.select().from(schema.uploadRows).where(eq(schema.uploadRows.uploadId, uploadId))
      ).filter((r) => (r.issues as string[]).length === 0);
      const distinct = new Set(okRows.map((r) => (r.rawData as { matricNo: string }).matricNo)).size;
      console.log(`  (ok rows: ${okTotal}, distinct matrics: ${distinct})`);

      console.log("\nCommit (idempotent bulk create):");
      const r1 = await commitIdentityUpload(tx, uploadId);
      check("created + updated = distinct students", r1.studentsCreated + r1.studentsUpdated, distinct);
      check("cohorts created", r1.cohortsCreated, 14);
      check("enrolments = distinct × 3 courses", r1.enrolmentsCreated, distinct * 3);

      console.log("\nRe-commit (idempotency):");
      const r2 = await commitIdentityUpload(tx, uploadId);
      check("no new students", r2.studentsCreated, 0);
      check("no new cohorts", r2.cohortsCreated, 0);
      check("no new enrolments", r2.enrolmentsCreated, 0);
      check("existing students updated in place", r2.studentsUpdated, distinct);
    } finally {
      await client.query("rollback").catch(() => {});
    }
  } finally {
    client.release();
    await pool.end();
  }

  console.log(`\n${failed === 0 ? "✓ ALL PASSED" : "✗ FAILURES"}: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("✗ phase1-test crashed:", e);
  process.exit(1);
});
