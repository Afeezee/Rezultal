import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, courses, departments } from "@/db/schema";
import {
  currentStaff,
  currentStudent,
  isCurrentUserAdmin,
  staffTeaches,
} from "@/lib/auth/context";
import type { InsightScope, ScopeRef } from "./insights";

/** department_id that a scope resolves to, for HOD access checks. */
async function scopeDepartmentId(
  scopeType: InsightScope,
  scopeId: string,
): Promise<string | null> {
  if (scopeType === "department") return scopeId;
  if (scopeType === "course") {
    const c = await db.query.courses.findFirst({ where: eq(courses.id, scopeId) });
    return c?.departmentId ?? null;
  }
  if (scopeType === "class") {
    const c = await db.query.classes.findFirst({ where: eq(classes.id, scopeId) });
    return c?.departmentId ?? null;
  }
  return null; // faculty and student scopes resolved separately
}

/**
 * Mirrors the RLS SELECT policies on llm_insights/aggregates in application
 * code (owner client is used until Neon Authorize is live — see
 * lib/auth/context.ts). Keep in sync with src/db/schema/analytics.ts.
 */
export async function canViewScope(ref: ScopeRef): Promise<boolean> {
  if (await isCurrentUserAdmin()) return true;

  if (ref.scopeType === "student") {
    const student = await currentStudent();
    return !!student && student.id === ref.scopeId;
  }

  const staff = await currentStaff();
  if (!staff) return false;

  if (ref.scopeType === "course") {
    if (await staffTeaches(staff.id, ref.scopeId, ref.session, ref.semester)) {
      return true;
    }
  }

  if (staff.role !== "hod") return false;

  if (ref.scopeType === "faculty") {
    const dept = await db.query.departments.findFirst({
      where: eq(departments.id, staff.departmentId),
    });
    return !!dept && dept.facultyId === ref.scopeId;
  }

  const deptId = await scopeDepartmentId(ref.scopeType, ref.scopeId);
  return deptId === staff.departmentId;
}
