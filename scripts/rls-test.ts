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
  // pg_session_jwt resolves the identity lazily; the very first auth.user_id()
  // call in a connection can come back null. Warm it up (as owner — the
  // authenticated role has no direct EXECUTE on auth.*) before asserting.
  await client.query("select auth.user_id()");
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
    const ids = async (q: string, params: unknown[] = []) =>
      (await client.query(q, params)).rows[0].id as string;

    const eng = await ids(
      `insert into colleges(code, name) values ('TENG','RLS-Test Engineering') returning id`,
    );
    const sci = await ids(
      `insert into colleges(code, name) values ('TSCI','RLS-Test Science') returning id`,
    );
    const cpe = await ids(
      `insert into departments(college_id, code, name) values ($1,'TCPE','RLS-Test Computer Eng') returning id`,
      [eng],
    );
    const bch = await ids(
      `insert into departments(college_id, code, name) values ($1,'TBCH','RLS-Test Biochem') returning id`,
      [sci],
    );
    const cohort = await ids(
      `insert into cohorts(department_id, level, session) values ($1,100,'2098/2099') returning id`,
      [cpe],
    );
    const alice = await ids(
      `insert into students(clerk_user_id, matric_no, name, level, department_id, cohort_id)
       values ('rls_alice','T/98/CE/001','ALICE TEST',100,$1,$2) returning id`,
      [cpe, cohort],
    );
    const bob = await ids(
      `insert into students(clerk_user_id, matric_no, name, level, department_id, cohort_id)
       values ('rls_bob','T/98/CE/002','BOB TEST',100,$1,$2) returning id`,
      [cpe, cohort],
    );
    const lect = await ids(
      `insert into staff(clerk_user_id, department_id, subrole) values ('rls_lect',$1,'lecturer') returning id`,
      [cpe],
    );
    await client.query(
      `insert into staff(clerk_user_id, department_id, subrole) values ('rls_hod',$1,'hod')`,
      [cpe],
    );
    // Lecturer in the OTHER college's department, assigned to nothing here.
    await client.query(
      `insert into staff(clerk_user_id, department_id, subrole) values ('rls_other',$1,'lecturer')`,
      [bch],
    );
    const course = await ids(
      `insert into courses(department_id, code, title, credit_units, level, semester)
       values ($1,'TCPE101','RLS Test Course',3,100,'first') returning id`,
      [cpe],
    );
    await client.query(
      `insert into course_assignments(course_id, staff_id, session, semester) values ($1,$2,'2098/2099','first')`,
      [course, lect],
    );
    const enrAlice = await ids(
      `insert into enrolments(student_id, course_id, session, semester) values ($1,$2,'2098/2099','first') returning id`,
      [alice, course],
    );
    const enrBob = await ids(
      `insert into enrolments(student_id, course_id, session, semester) values ($1,$2,'2098/2099','first') returning id`,
      [bob, course],
    );
    const scoreAlice = await ids(
      `insert into scores(enrolment_id, att_score, ca_score, exam_score, total_score, grade, entered_by, status)
       values ($1,8,18,60,86,'A',$2,'published') returning id`,
      [enrAlice, lect],
    );
    const scoreBob = await ids(
      `insert into scores(enrolment_id, att_score, ca_score, exam_score, total_score, grade, entered_by, status)
       values ($1,6,14,35,55,'C',$2,'published') returning id`,
      [enrBob, lect],
    );
    await client.query(
      `insert into gpa_records(student_id, session, semester, gpa, cgpa, classification)
       values ($1,'2098/2099','first',5.0,5.0,'first_class'),($2,'2098/2099','first',3.0,3.0,'second_class_lower')`,
      [alice, bob],
    );

    const student = (sub: string): Claims => ({ sub, role: "student" });
    const staffC = (sub: string): Claims => ({ sub, role: "staff" });
    const admin: Claims = { sub: "rls_admin", role: "admin" };

    // ── Alice (student): sees own, not Bob's ────────────────────────────────
    console.log("\nAlice (student):");
    await asUser(client, student("rls_alice"), async () => {
      check("own score visible", await count(client, "select count(*)::int n from scores where id=$1", [scoreAlice]), 1);
      check("Bob's score hidden", await count(client, "select count(*)::int n from scores where id=$1", [scoreBob]), 0);
      check("only own gpa visible", await count(client, "select count(*)::int n from gpa_records where student_id in ($1,$2)", [alice, bob]), 1);
      check("audit log hidden", await count(client, "select count(*)::int n from score_audit_log"), 0);
      check("own student row only", await count(client, "select count(*)::int n from students where id in ($1,$2)", [alice, bob]), 1);
    });

    // ── Bob: symmetric ───────────────────────────────────────────────────────
    console.log("\nBob (student):");
    await asUser(client, student("rls_bob"), async () => {
      check("own score visible", await count(client, "select count(*)::int n from scores where id=$1", [scoreBob]), 1);
      check("Alice's score hidden", await count(client, "select count(*)::int n from scores where id=$1", [scoreAlice]), 0);
    });

    // ── Assigned lecturer: sees both scores in their course ─────────────────
    console.log("\nAssigned lecturer:");
    await asUser(client, staffC("rls_lect"), async () => {
      check("both course scores visible", await count(client, "select count(*)::int n from scores where id in ($1,$2)", [scoreAlice, scoreBob]), 2);
      check("own assignment visible", await count(client, "select count(*)::int n from course_assignments where course_id=$1", [course]), 1);
    });

    // ── Unassigned lecturer (other college): sees none ──────────────────────
    console.log("\nUnassigned lecturer (other college):");
    await asUser(client, staffC("rls_other"), async () => {
      check("no scores visible", await count(client, "select count(*)::int n from scores where id in ($1,$2)", [scoreAlice, scoreBob]), 0);
      check("no CPE students visible", await count(client, "select count(*)::int n from students where id in ($1,$2)", [alice, bob]), 0);
    });

    // ── HOD: department-wide reads ───────────────────────────────────────────
    console.log("\nHOD (department head):");
    await asUser(client, staffC("rls_hod"), async () => {
      check("dept scores visible", await count(client, "select count(*)::int n from scores where id in ($1,$2)", [scoreAlice, scoreBob]), 2);
      check("dept gpa visible", await count(client, "select count(*)::int n from gpa_records where student_id in ($1,$2)", [alice, bob]), 2);
    });

    // ── Admin: unrestricted ──────────────────────────────────────────────────
    console.log("\nAdmin:");
    await asUser(client, admin, async () => {
      check("both scores visible", await count(client, "select count(*)::int n from scores where id in ($1,$2)", [scoreAlice, scoreBob]), 2);
    });

    // ── Write isolation ──────────────────────────────────────────────────────
    console.log("\nWrite isolation:");
    await asUser(client, student("rls_alice"), async () => {
      let denied = false;
      await client.query("savepoint sp_w1");
      try {
        await client.query(
          "insert into scores(enrolment_id, entered_by, status) values ($1,$2,'draft')",
          [enrAlice, lect],
        );
      } catch {
        denied = true;
      }
      await client.query("rollback to savepoint sp_w1");
      check("student INSERT into scores denied", denied, true);
    });
    await asUser(client, staffC("rls_other"), async () => {
      let denied = false;
      await client.query("savepoint sp_w2");
      try {
        await client.query(
          "update scores set exam_score = 1 where id = $1",
          [scoreAlice],
        );
        // RLS makes unmatched UPDATE a silent no-op; verify nothing changed.
        const r = await client.query("select count(*)::int n from scores where id=$1 and exam_score=1", [scoreAlice]);
        denied = Number(r.rows[0].n) === 0;
      } catch {
        denied = true;
      }
      await client.query("rollback to savepoint sp_w2");
      check("unassigned lecturer UPDATE is a no-op", denied, true);
    });
  } finally {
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
