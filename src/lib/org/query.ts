import "server-only";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { cohorts, colleges, departments, enrolments } from "@/db/schema";

/** Most recent (session, semester) with any enrolment, or a sane default. */
export async function getLatestSessionSemester(
  db: Db,
): Promise<{ session: string; semester: "first" | "second" }> {
  const [row] = await db
    .select({ session: enrolments.session, semester: enrolments.semester })
    .from(enrolments)
    .orderBy(desc(enrolments.session), desc(enrolments.semester))
    .limit(1);
  if (row) return { session: row.session, semester: row.semester };
  const y = new Date().getFullYear();
  return { session: `${y}/${y + 1}`, semester: "first" };
}

export interface DepartmentOption {
  id: string;
  code: string;
  name: string;
  collegeCode: string;
  collegeName: string;
  label: string;
}

/** All departments, joined with their college, for select inputs. */
export async function listDepartmentOptions(db: Db): Promise<DepartmentOption[]> {
  const rows = await db
    .select({
      id: departments.id,
      code: departments.code,
      name: departments.name,
      collegeCode: colleges.code,
      collegeName: colleges.name,
    })
    .from(departments)
    .innerJoin(colleges, eq(colleges.id, departments.collegeId))
    .orderBy(colleges.code, departments.code);
  return rows.map((r) => ({ ...r, label: `${r.collegeCode}·${r.code} — ${r.name}` }));
}

/** Find a cohort by (department, level, session), or create it if missing. */
export async function findOrCreateCohort(
  db: Db,
  departmentId: string,
  level: number,
  session: string,
): Promise<string> {
  const [existing] = await db
    .select({ id: cohorts.id })
    .from(cohorts)
    .where(
      and(
        eq(cohorts.departmentId, departmentId),
        eq(cohorts.level, level),
        eq(cohorts.session, session),
      ),
    )
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(cohorts)
    .values({ departmentId, level, session })
    .onConflictDoNothing()
    .returning({ id: cohorts.id });
  if (created) return created.id;
  // Lost a race with a concurrent insert — fetch what won.
  const [row] = await db
    .select({ id: cohorts.id })
    .from(cohorts)
    .where(
      and(
        eq(cohorts.departmentId, departmentId),
        eq(cohorts.level, level),
        eq(cohorts.session, session),
      ),
    )
    .limit(1);
  return row.id;
}
