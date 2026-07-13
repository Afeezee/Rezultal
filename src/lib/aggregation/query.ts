import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { aggregates, colleges, departments } from "@/db/schema";
import type { AggregateScope } from "./service";

export async function getAggregate(
  db: Db,
  scopeType: AggregateScope,
  scopeId: string,
  session: string,
  semester: "first" | "second",
) {
  const [row] = await db
    .select()
    .from(aggregates)
    .where(
      and(
        eq(aggregates.scopeType, scopeType),
        eq(aggregates.scopeId, scopeId),
        eq(aggregates.session, session),
        eq(aggregates.semester, semester),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    meanScore: row.meanScore != null ? Number(row.meanScore) : null,
    passRate: row.passRate != null ? Number(row.passRate) : null,
    gradeDistribution: (row.gradeDistribution ?? {}) as Record<string, number>,
    computedAt: row.computedAt,
  };
}

export interface DeptSummary {
  id: string;
  code: string;
  name: string;
  collegeId: string;
  meanScore: number | null;
  passRate: number | null;
}

/** Departments (optionally within a college) with their aggregate for a term. */
export async function listDepartmentSummaries(
  db: Db,
  session: string,
  semester: "first" | "second",
  collegeId?: string,
): Promise<DeptSummary[]> {
  const deptRows = collegeId
    ? await db.select().from(departments).where(eq(departments.collegeId, collegeId))
    : await db.select().from(departments);
  const out: DeptSummary[] = [];
  for (const d of deptRows) {
    const agg = await getAggregate(db, "department", d.id, session, semester);
    out.push({
      id: d.id,
      code: d.code,
      name: d.name,
      collegeId: d.collegeId,
      meanScore: agg?.meanScore ?? null,
      passRate: agg?.passRate ?? null,
    });
  }
  return out;
}

export async function listColleges(db: Db) {
  return db.select().from(colleges).orderBy(colleges.code);
}

export async function getCollege(db: Db, id: string) {
  const [row] = await db.select().from(colleges).where(eq(colleges.id, id)).limit(1);
  return row ?? null;
}

export async function getDepartment(db: Db, id: string) {
  const [row] = await db.select().from(departments).where(eq(departments.id, id)).limit(1);
  return row ?? null;
}
