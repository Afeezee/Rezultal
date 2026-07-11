import { config } from "dotenv";
import { Pool, neonConfig, type PoolClient } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"] });
neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;

// ── tiny assertion harness ───────────────────────────────────────────────────
let passed = 0;
let failed = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = actual === expected;
  console.log(`  ${ok ? "✓" : "✗"} ${name}  (got ${actual}, want ${expected})`);
  if (ok) passed++;
  else failed++;
}

type Claims = { sub: string; role?: string };

/** Run `fn` as the `authenticated` role with the given simulated Clerk JWT. */
async function asUser<T>(
  client: PoolClient,
  claims: Claims,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query("reset role");
  await client.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify(claims),
  ]);
  await client.query("set role authenticated");
  try {
    return await fn();
  } finally {
    await client.query("reset role");
  }
}

async function count(client: PoolClient, sql: string, params: unknown[] = []) {
  const r = await client.query(sql, params);
  return Number(r.rows[0].n);
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();

  try {
    await client.query("begin");

    // ── Seed (as owner; owner bypasses RLS) ─────────────────────────────────
    const fac = (
      await client.query(
        "insert into faculties(name) values ('RLS-TEST Faculty') returning id",
      )
    ).rows[0].id;
    const dept = (
      await client.query(
        "insert into departments(faculty_id, name) values ($1,'RLS-TEST Dept') returning id",
        [fac],
      )
    ).rows[0].id;
    const dept2 = (
      await client.query(
        "insert into departments(faculty_id, name) values ($1,'RLS-TEST Dept2') returning id",
        [fac],
      )
    ).rows[0].id;
    const cls = (
      await client.query(
        "insert into classes(department_id, level, entry_year) values ($1,100,2023) returning id",
        [dept],
      )
    ).rows[0].id;
    const alice = (
      await client.query(
        "insert into students(clerk_user_id, matric_no, class_id, department_id) values ('user_alice','MAT-ALICE',$1,$2) returning id",
        [cls, dept],
      )
    ).rows[0].id;
    const bob = (
      await client.query(
        "insert into students(clerk_user_id, matric_no, class_id, department_id) values ('user_bob','MAT-BOB',$1,$2) returning id",
        [cls, dept],
      )
    ).rows[0].id;
    const lect = (
      await client.query(
        "insert into staff(clerk_user_id, department_id, role) values ('user_lect',$1,'lecturer') returning id",
        [dept],
      )
    ).rows[0].id;
    await client.query(
      "insert into staff(clerk_user_id, department_id, role) values ('user_hod',$1,'hod')",
      [dept],
    );
    // A lecturer in a DIFFERENT department who teaches nothing here.
    await client.query(
      "insert into staff(clerk_user_id, department_id, role) values ('user_other',$1,'lecturer')",
      [dept2],
    );
    const course = (
      await client.query(
        "insert into courses(department_id, code, title, credit_units, level, semester) values ($1,'RLS101','RLS Test Course',3,100,'first') returning id",
        [dept],
      )
    ).rows[0].id;
    await client.query(
      "insert into teaching_assignments(staff_id, course_id, session, semester) values ($1,$2,'2023/2024','first')",
      [lect, course],
    );
    const enrAlice = (
      await client.query(
        "insert into enrolments(student_id, course_id, session, semester) values ($1,$2,'2023/2024','first') returning id",
        [alice, course],
      )
    ).rows[0].id;
    const enrBob = (
      await client.query(
        "insert into enrolments(student_id, course_id, session, semester) values ($1,$2,'2023/2024','first') returning id",
        [bob, course],
      )
    ).rows[0].id;
    const scoreAlice = (
      await client.query(
        "insert into scores(enrolment_id, ca_score, exam_score, total_score, grade, entered_by, status) values ($1,25,60,85,'A',$2,'published') returning id",
        [enrAlice, lect],
      )
    ).rows[0].id;
    const scoreBob = (
      await client.query(
        "insert into scores(enrolment_id, ca_score, exam_score, total_score, grade, entered_by, status) values ($1,20,50,70,'B',$2,'published') returning id",
        [enrBob, lect],
      )
    ).rows[0].id;
    await client.query(
      "insert into gpa_records(student_id, session, semester, gpa, cgpa, classification) values ($1,'2023/2024','first',5.0,5.0,'first_class'),($2,'2023/2024','first',4.0,4.0,'second_class_upper')",
      [alice, bob],
    );

    const student = (sub: string): Claims => ({ sub, role: "student" });
    const staffC = (sub: string): Claims => ({ sub, role: "staff" });
    const admin: Claims = { sub: "user_admin", role: "admin" };

    // ── Alice (student): sees own, not Bob's ────────────────────────────────
    console.log("\nAlice (student):");
    await asUser(client, student("user_alice"), async () => {
      check("scores visible", await count(client, "select count(*)::int n from scores"), 1);
      check("own score visible", await count(client, "select count(*)::int n from scores where id=$1", [scoreAlice]), 1);
      check("Bob's score hidden", await count(client, "select count(*)::int n from scores where id=$1", [scoreBob]), 0);
      check("gpa rows visible", await count(client, "select count(*)::int n from gpa_records"), 1);
      check("cannot see Bob's gpa", await count(client, "select count(*)::int n from gpa_records where student_id=$1", [bob]), 0);
      check("audit log hidden from student", await count(client, "select count(*)::int n from score_audit_log"), 0);
    });

    // ── Bob (student): symmetric ────────────────────────────────────────────
    console.log("\nBob (student):");
    await asUser(client, student("user_bob"), async () => {
      check("scores visible", await count(client, "select count(*)::int n from scores"), 1);
      check("own score visible", await count(client, "select count(*)::int n from scores where id=$1", [scoreBob]), 1);
      check("Alice's score hidden", await count(client, "select count(*)::int n from scores where id=$1", [scoreAlice]), 0);
    });

    // ── Lecturer (teaches the course): sees both ────────────────────────────
    console.log("\nLecturer (teaches RLS101):");
    await asUser(client, staffC("user_lect"), async () => {
      check("both scores visible", await count(client, "select count(*)::int n from scores"), 2);
    });

    // ── Other lecturer (different dept, teaches nothing): sees none ──────────
    console.log("\nOther lecturer (unrelated dept):");
    await asUser(client, staffC("user_other"), async () => {
      check("no scores visible", await count(client, "select count(*)::int n from scores"), 0);
    });

    // ── HOD (department head): sees dept scores + gpa ───────────────────────
    console.log("\nHOD (department head):");
    await asUser(client, staffC("user_hod"), async () => {
      check("dept scores visible", await count(client, "select count(*)::int n from scores"), 2);
      check("dept gpa visible", await count(client, "select count(*)::int n from gpa_records"), 2);
    });

    // ── Admin: sees everything (scoped to this test's own rows, since the DB
    // may already hold unrelated seed/demo data — admin's policy is
    // deliberately unscoped, so we assert on known ids, not a table-wide count) ──
    console.log("\nAdmin:");
    await asUser(client, admin, async () => {
      check(
        "both test scores visible",
        await count(client, "select count(*)::int n from scores where id in ($1,$2)", [
          scoreAlice,
          scoreBob,
        ]),
        2,
      );
      check(
        "both test gpa rows visible",
        await count(
          client,
          "select count(*)::int n from gpa_records where student_id in ($1,$2)",
          [alice, bob],
        ),
        2,
      );
    });

    // ── Write isolation: a student cannot insert a score ────────────────────
    console.log("\nWrite isolation:");
    await asUser(client, student("user_alice"), async () => {
      let denied = false;
      // Savepoint so the expected RLS rejection doesn't abort the whole txn.
      await client.query("savepoint sp_write");
      try {
        await client.query(
          "insert into scores(enrolment_id, entered_by, status) values ($1,$2,'draft')",
          [enrAlice, lect],
        );
      } catch {
        denied = true;
      }
      await client.query("rollback to savepoint sp_write");
      check("student INSERT into scores denied", denied, true);
    });
  } finally {
    // Roll back all seed data — the test leaves nothing behind.
    await client.query("rollback").catch(() => {});
    client.release();
    await pool.end();
  }

  console.log(`\n${failed === 0 ? "✓ ALL PASSED" : "✗ FAILURES"}: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("✗ rls-test crashed:", e.message);
  process.exit(1);
});
