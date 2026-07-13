import { config } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and, eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db";
import { createIdentityUpload, commitIdentityUpload } from "@/lib/import/phase1";
import { getGradebook, saveGradebook } from "@/lib/import/gradebook";
import { publishCourseResults } from "@/lib/results/publish";

config({ path: [".env.local", ".env"] });

const FILE = "C:/Users/DELL/Downloads/RACOET TEMPLATE.xlsx";
const SESSION = "2024/2025";
const SEMESTER = "first" as const;

/**
 * Persistent end-to-end demo: import the real Engineering workbook (Phase 1),
 * assign a demo lecturer to one course, fill + publish its scores. Idempotent
 * enough to re-run (import is idempotent; scores upsert). Requires
 * `npm run db:seed-config` first.
 */
async function main() {
  if (!existsSync(FILE)) throw new Error(`${FILE} not found`);
  const db = drizzle(neon(process.env.DATABASE_URL!), { schema }) as unknown as Db;

  const [eng] = await db.select().from(schema.colleges).where(eq(schema.colleges.code, "ENG")).limit(1);
  if (!eng) throw new Error("Run `npm run db:seed-config` first (ENG college missing).");

  console.log("Phase 1: importing Engineering workbook…");
  const { uploadId, summaries } = await createIdentityUpload(db, {
    collegeId: eng.id,
    uploadedBy: "seed_demo",
    session: SESSION,
    semester: SEMESTER,
    fileName: "RACOET TEMPLATE.xlsx",
    buffer: readFileSync(FILE),
  });
  const commit = await commitIdentityUpload(db, uploadId);
  console.log(`  ${summaries.length} sheets → ${commit.studentsCreated} new / ${commit.studentsUpdated} updated students, ${commit.cohortsCreated} cohorts, ${commit.enrolmentsCreated} enrolments`);

  // Pick the first CPE 100L course and assign a demo lecturer.
  const [cpe] = await db.select().from(schema.departments).where(eq(schema.departments.code, "CPE")).limit(1);
  const [course] = await db
    .select()
    .from(schema.courses)
    .where(and(eq(schema.courses.departmentId, cpe.id), eq(schema.courses.level, 100), eq(schema.courses.semester, "first")))
    .limit(1);
  if (!course) throw new Error("No CPE 100L course — run seed-config.");

  let [lect] = await db.select().from(schema.staff).where(eq(schema.staff.clerkUserId, "seed_demo_lecturer")).limit(1);
  if (!lect) {
    [lect] = await db.insert(schema.staff).values({ clerkUserId: "seed_demo_lecturer", departmentId: cpe.id, subrole: "lecturer" }).returning();
  }
  const [existingAssign] = await db
    .select()
    .from(schema.courseAssignments)
    .where(and(eq(schema.courseAssignments.courseId, course.id), eq(schema.courseAssignments.staffId, lect.id), eq(schema.courseAssignments.session, SESSION), eq(schema.courseAssignments.semester, SEMESTER)))
    .limit(1);
  if (!existingAssign) {
    await db.insert(schema.courseAssignments).values({ courseId: course.id, staffId: lect.id, session: SESSION, semester: SEMESTER });
  }
  console.log(`  Assigned demo lecturer to ${course.code}`);

  // Fill scores deterministically, then publish.
  const rows = await getGradebook(db, { courseId: course.id, session: SESSION, semester: SEMESTER });
  const inputs = rows.map((r, i) => {
    // Spread grades across the scale so charts/at-risk have signal.
    const bump = (i * 7) % 40; // 0..39
    return { enrolmentId: r.enrolmentId, att: 6 + (i % 5), ca: 10 + (i % 11), exam: 25 + bump };
  });
  const saved = await saveGradebook(db, lect.id, inputs);
  console.log(`  Gradebook: ${saved.saved} scores entered`);

  const pub = await publishCourseResults(db, { courseId: course.id, session: SESSION, semester: SEMESTER, actorClerkUserId: "seed_demo" });
  console.log(`  Published: ${pub.published} scores, ${pub.studentsRecomputed} GPAs recomputed, ${pub.notified} notified`);

  console.log("\n✓ Demo seed complete.");
  console.log(`  College ENG, ${course.code} (${course.id}) published for ${SESSION} first semester.`);
  console.log("  Log in as admin → Overview to drill into College of Engineering → Computer Engineering.");
  console.log("  Optionally run `npm run db:generate-insights` (needs Groq reachable) to populate AI insights.");
}

main().catch((e) => {
  console.error("✗ seed-demo failed:", e);
  process.exit(1);
});
