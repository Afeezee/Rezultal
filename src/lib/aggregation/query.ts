import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { aggregates, departments, faculties } from "@/db/schema";
import type { AggregateScope } from "./service";

export async function getAggregate(
  db: Db,
  scopeType: AggregateScope,
  scopeId: string,
  session: string,
  semester: "first" | "second",
) {
  const row = await db.query.aggregates.findFirst({
    where: and(
      eq(aggregates.scopeType, scopeType),
      eq(aggregates.scopeId, scopeId),
      eq(aggregates.session, session),
      eq(aggregates.semester, semester),
    ),
  });
  if (!row) return null;
  return {
    meanScore: row.meanScore != null ? Number(row.meanScore) : null,
    passRate: row.passRate != null ? Number(row.passRate) : null,
    gradeDistribution: (row.gradeDistribution ?? {}) as Record<string, number>,
    computedAt: row.computedAt,
  };
}

export interface DepartmentSummary {
  id: string;
  name: string;
  facultyId: string;
  meanScore: number | null;
  passRate: number | null;
}

/** Every department in a faculty (or all departments), with their aggregate. */
export async function listDepartmentSummaries(
  db: Db,
  session: string,
  semester: "first" | "second",
  facultyId?: string,
): Promise<DepartmentSummary[]> {
  const depts = facultyId
    ? await db.query.departments.findMany({ where: eq(departments.facultyId, facultyId) })
    : await db.query.departments.findMany();

  const out: DepartmentSummary[] = [];
  for (const d of depts) {
    const agg = await getAggregate(db, "department", d.id, session, semester);
    out.push({
      id: d.id,
      name: d.name,
      facultyId: d.facultyId,
      meanScore: agg?.meanScore ?? null,
      passRate: agg?.passRate ?? null,
    });
  }
  return out;
}

export async function listFaculties(db: Db) {
  return db.query.faculties.findMany();
}

export async function getFaculty(db: Db, id: string) {
  return db.query.faculties.findFirst({ where: eq(faculties.id, id) });
}

export async function getDepartment(db: Db, id: string) {
  return db.query.departments.findFirst({ where: eq(departments.id, id) });
}
