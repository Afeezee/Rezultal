import { config } from "dotenv";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db";
import {
  commitUpload,
  createUpload,
  reviewUpload,
  saveMapping,
} from "@/lib/ingest/service";
import { publishCourseResults } from "@/lib/results/publish";
import type { ParsedSheet } from "@/lib/ingest/parse";

config({ path: [".env.local", ".env"] });
neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;

let passed = 0;
let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  console.log(`  ${ok ? "✓" : "✗"} ${name}  (got ${actual}, want ${expected})`);
  if (ok) passed++;
  else failed++;
}

class Rollback extends Error {}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const dbAll = drizzle(pool, { schema });
  const SESSION = "2099/2100";
  const SEMESTER = "first" as const;

  try {
    await dbAll.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;

      // ── Seed ────────────────────────────────────────────────────────────
      const [fac] = await tx
        .insert(schema.faculties)
        .values({ name: "PIPE Faculty" })
        .returning();
      const [dept] = await tx
        .insert(schema.departments)
        .values({ facultyId: fac.id, name: "PIPE Dept" })
        .returning();
      const [cls] = await tx
        .insert(schema.classes)
        .values({ departmentId: dept.id, level: 100, entryYear: 2099 })
        .returning();
      const [alice] = await tx
        .insert(schema.students)
        .values({ clerkUserId: "pipe_a", matricNo: "PIPEA", classId: cls.id, departmentId: dept.id })
        .returning();
      const [bob] = await tx
        .insert(schema.students)
        .values({ clerkUserId: "pipe_b", matricNo: "PIPEB", classId: cls.id, departmentId: dept.id })
        .returning();
      const [lect] = await tx
        .insert(schema.staff)
        .values({ clerkUserId: "pipe_lect", departmentId: dept.id, role: "lecturer" })
        .returning();
      const [course] = await tx
        .insert(schema.courses)
        .values({ departmentId: dept.id, code: "PIPE101", title: "Pipeline Test", creditUnits: 3, level: 100, semester: SEMESTER })
        .returning();
      await tx.insert(schema.teachingAssignments).values({
        staffId: lect.id,
        courseId: course.id,
        session: SESSION,
        semester: SEMESTER,
      });
      await tx.insert(schema.enrolments).values([
        { studentId: alice.id, courseId: course.id, session: SESSION, semester: SEMESTER },
        { studentId: bob.id, courseId: course.id, session: SESSION, semester: SEMESTER },
      ]);

      // ── Upload → map → review → commit ─────────────────────────────────
      const parsed: ParsedSheet = {
        headers: ["Matric No", "CA", "Exam"],
        rows: [
          { "Matric No": "PIPEA", CA: "25", Exam: "60" }, // 85 → A
          { "Matric No": "PIPEB", CA: "20", Exam: "35" }, // 55 → C
        ],
        rowCount: 2,
      };

      const up = await createUpload(tx, {
        lecturerId: lect.id,
        courseId: course.id,
        session: SESSION,
        semester: SEMESTER,
        fileName: "results.csv",
        parsed,
      });
      console.log("\nColumn mapping:");
      check("matric_no auto-mapped", up.suggested.mapping.matric_no, "Matric No");
      check("ca_score auto-mapped", up.suggested.mapping.ca_score, "CA");
      check("exam_score auto-mapped", up.suggested.mapping.exam_score, "Exam");

      await saveMapping(tx, up.uploadId, up.suggested.mapping);

      console.log("\nReview:");
      const review = await reviewUpload(tx, up.uploadId);
      check("both rows matched", review.summary.matched, 2);
      check("both committable", review.summary.committable, 2);
      check("no errors", review.summary.withErrors, 0);

      console.log("\nCommit:");
      const commit = await commitUpload(tx, up.uploadId, lect.id);
      check("2 inserted", commit.inserted, 2);

      console.log("\nPublish → GPA → aggregates:");
      const pub = await publishCourseResults(tx, {
        courseId: course.id,
        session: SESSION,
        semester: SEMESTER,
      });
      check("2 published", pub.published, 2);
      check("2 students recomputed", pub.studentsRecomputed, 2);

      // ── Verify downstream state ────────────────────────────────────────
      const gpas = await tx
        .select()
        .from(schema.gpaRecords)
        .where(eq(schema.gpaRecords.session, SESSION));
      check("2 gpa records", gpas.length, 2);
      const aliceGpa = gpas.find((g) => g.studentId === alice.id);
      const bobGpa = gpas.find((g) => g.studentId === bob.id);
      check("Alice GPA 5.00 (A)", Number(aliceGpa?.gpa), 5);
      check("Bob GPA 3.00 (C)", Number(bobGpa?.gpa), 3);

      const agg = await tx.query.aggregates.findFirst({
        where: and(
          eq(schema.aggregates.scopeType, "course"),
          eq(schema.aggregates.scopeId, course.id),
          eq(schema.aggregates.session, SESSION),
        ),
      });
      check("course mean = 70", Number(agg?.meanScore), 70);
      check("course pass rate = 100", Number(agg?.passRate), 100);

      // Roll everything back — the test leaves nothing behind.
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  } finally {
    await pool.end();
  }

  console.log(`\n${failed === 0 ? "✓ ALL PASSED" : "✗ FAILURES"}: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("✗ pipeline-test crashed:", e);
  process.exit(1);
});
