import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { collegeDepartmentConfig, colleges, departments } from "@/db/schema";
import type { CollegeConfig } from "@/lib/parser";

/**
 * Build a CollegeConfig from the DB (departments + college_department_config),
 * so the parser's vocabulary is data-driven and editable without code changes.
 */
export async function loadCollegeConfig(
  db: Db,
  collegeId: string,
): Promise<CollegeConfig | null> {
  const college = await db.query.colleges.findFirst({
    where: eq(colleges.id, collegeId),
  });
  if (!college) return null;

  const rows = await db
    .select({
      code: departments.code,
      name: departments.name,
      sheetPrefixes: collegeDepartmentConfig.sheetPrefixes,
      matricCodes: collegeDepartmentConfig.matricCodes,
      deptAliases: collegeDepartmentConfig.deptAliases,
    })
    .from(departments)
    .innerJoin(
      collegeDepartmentConfig,
      eq(collegeDepartmentConfig.departmentId, departments.id),
    )
    .where(eq(departments.collegeId, collegeId));

  return {
    code: college.code,
    name: college.name,
    departments: rows.map((r) => ({
      code: r.code,
      name: r.name,
      sheetPrefixes: r.sheetPrefixes,
      matricCodes: r.matricCodes,
      deptAliases: r.deptAliases,
    })),
  };
}
