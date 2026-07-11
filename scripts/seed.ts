import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import type { Db } from "@/db";
import { saveManualScores } from "@/lib/ingest/manualEntry";
import { publishCourseResults } from "@/lib/results/publish";

/**
 * Dev/demo seed data: one faculty, two departments, a class, a course, five
 * students, a lecturer and an HOD, and two fully-published prior semesters
 * (so GPA history, aggregates, and at-risk flagging have real data to show) —
 * plus a THIRD, still-open semester with enrolments but no scores yet, ready
 * for you to exercise the upload/gradebook/publish flow live in the browser.
 *
 * Uses the same tested service functions as production code (saveManualScores,
 * publishCourseResults) rather than hand-crafted rows, so seeded data exercises
 * — and proves — the real pipeline.
 *
 * Idempotent guard: aborts if "Computing" faculty already exists.
 */

config({ path: [".env.local", ".env"] });

const SESSION_1 = "2023/2024";
const SESSION_2 = "2024/2025";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL not set");
  const sql = neon(url);
  const db = drizzle(sql, { schema }) as unknown as Db;

  const existing = await db.query.faculties.findFirst({
    where: eq(schema.faculties.name, "Computing"),
  });
  if (existing) {
    console.log("✗ Seed data already present (faculty 'Computing' exists). Aborting.");
    process.exit(1);
  }

  console.log("Seeding org structure…");
  const [faculty] = await db
    .insert(schema.faculties)
    .values({ name: "Computing" })
    .returning();
  const [csDept] = await db
    .insert(schema.departments)
    .values({ facultyId: faculty.id, name: "Computer Science" })
    .returning();
  await db
    .insert(schema.departments)
    .values({ facultyId: faculty.id, name: "Software Engineering" });
  const [cls] = await db
    .insert(schema.classes)
    .values({ departmentId: csDept.id, level: 100, entryYear: 2023 })
    .returning();
  const [course] = await db
    .insert(schema.courses)
    .values({
      departmentId: csDept.id,
      code: "CSC101",
      title: "Introduction to Computer Science",
      creditUnits: 3,
      level: 100,
      semester: "first",
    })
    .returning();

  console.log("Seeding people…");
  // clerkUserId placeholders are treated as "unclaimed" by the linking flows
  // (only ids starting with "user_" count as real accounts). The email column
  // powers instant self-linking: sign up with a matching email → auto-linked.
  const studentSeeds = [
    { matricNo: "CSC/23/001", clerkUserId: "seed_student_1", email: "csc23001@student.oauife.edu.ng" },
    { matricNo: "CSC/23/002", clerkUserId: "seed_student_2", email: "csc23002@student.oauife.edu.ng" },
    { matricNo: "CSC/23/003", clerkUserId: "seed_student_3", email: "csc23003@student.oauife.edu.ng" },
    { matricNo: "CSC/23/004", clerkUserId: "seed_student_4", email: "csc23004@student.oauife.edu.ng" },
    { matricNo: "CSC/23/005", clerkUserId: "seed_student_5", email: "csc23005@student.oauife.edu.ng" },
  ];
  const students = [];
  for (const s of studentSeeds) {
    const [row] = await db
      .insert(schema.students)
      .values({ ...s, classId: cls.id, departmentId: csDept.id })
      .returning();
    students.push(row);
  }

  const [lecturer] = await db
    .insert(schema.staff)
    .values({ clerkUserId: "seed_lecturer_1", departmentId: csDept.id, role: "lecturer" })
    .returning();
  await db
    .insert(schema.staff)
    .values({ clerkUserId: "seed_hod_1", departmentId: csDept.id, role: "hod" });

  console.log("Seeding enrolments + teaching assignments (3 offerings)…");
  const offerings: { session: string; semester: "first" | "second" }[] = [
    { session: SESSION_1, semester: "first" },
    { session: SESSION_1, semester: "second" },
    { session: SESSION_2, semester: "first" },
  ];
  for (const o of offerings) {
    await db.insert(schema.teachingAssignments).values({
      staffId: lecturer.id,
      courseId: course.id,
      session: o.session,
      semester: o.semester,
    });
    await db.insert(schema.enrolments).values(
      students.map((s) => ({
        studentId: s.id,
        courseId: course.id,
        session: o.session,
        semester: o.semester,
      })),
    );
  }

  // scores[semesterIndex][studentIndex] = [ca, exam]
  const semesterScores: [number, number][][] = [
    [
      [25, 60], // student1: 85 A
      [20, 45], // student2: 65 B
      [15, 38], // student3: 53 C
      [12, 34], // student4: 46 D
      [20, 50], // student5: 70 A
    ],
    [
      [26, 62], // student1: 88 A
      [21, 47], // student2: 68 B
      [15, 40], // student3: 55 C
      [12, 35], // student4: 47 D
      [10, 20], // student5: 30 F — simulated decline
    ],
  ];

  for (let i = 0; i < 2; i++) {
    const { session, semester } = offerings[i];
    console.log(`Entering + publishing scores for ${session} ${semester}…`);
    const enrolmentRows = await db.query.enrolments.findMany({
      where: (e, { and, eq }) =>
        and(eq(e.courseId, course.id), eq(e.session, session), eq(e.semester, semester)),
    });
    const byStudent = new Map(enrolmentRows.map((e) => [e.studentId, e.id]));

    await saveManualScores(
      db,
      lecturer.id,
      students.map((s, idx) => ({
        enrolmentId: byStudent.get(s.id)!,
        caScore: semesterScores[i][idx][0],
        examScore: semesterScores[i][idx][1],
      })),
    );
    const result = await publishCourseResults(db, { courseId: course.id, session, semester });
    console.log(`  published=${result.published} studentsRecomputed=${result.studentsRecomputed}`);
  }

  console.log("\n✓ Seed complete.");
  console.log(`  Faculty: Computing (${faculty.id})`);
  console.log(`  Department: Computer Science (${csDept.id})`);
  console.log(`  Course: CSC101 (${course.id})`);
  console.log(`  Lecturer staff id: ${lecturer.id} (link via /admin/link)`);
  console.log(`  Students: ${studentSeeds.map((s) => s.matricNo).join(", ")}`);
  console.log(
    `  ${SESSION_1} first + second semester: published (student 5 has a CGPA drop → should appear at-risk)`,
  );
  console.log(`  ${SESSION_2} first semester: enrolled, no scores yet — try the upload/gradebook UI`);
}

main().catch((e) => {
  console.error("✗ seed failed:", e);
  process.exit(1);
});
