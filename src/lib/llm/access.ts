import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { cohorts, courses, departments } from "@/db/schema";
import {
  adminCanAccessCollege,
  currentStaff,
  currentStudent,
  isCurrentUserAdmin,
  staffAssigned,
} from "@/lib/auth/context";
import type { ScopeRef, InsightScope } from "./insights";

async function scopeDepartmentId(scope: InsightScope, id: string): Promise<string | null> {
  if (scope === "department") return id;
  if (scope === "course") {
    const c = await db.query.courses.findFirst({ where: eq(courses.id, id) });
    return c?.departmentId ?? null;
  }
  if (scope === "cohort") {
    const c = await db.query.cohorts.findFirst({ where: eq(cohorts.id, id) });
    return c?.departmentId ?? null;
  }
  return null;
}

async function scopeCollegeId(scope: InsightScope, id: string): Promise<string | null> {
  if (scope === "college") return id;
  const deptId = await scopeDepartmentId(scope, id);
  if (!deptId) return null;
  const d = await db.query.departments.findFirst({ where: eq(departments.id, deptId) });
  return d?.collegeId ?? null;
}

/** Mirrors the RLS SELECT policies on llm_insights/aggregates in app code. */
export async function canViewScope(ref: ScopeRef): Promise<boolean> {
  if (await isCurrentUserAdmin()) {
    if (ref.scopeType === "university") return true;
    const collegeId = await scopeCollegeId(ref.scopeType, ref.scopeId);
    return collegeId ? adminCanAccessCollege(collegeId) : true;
  }

  if (ref.scopeType === "student") {
    const student = await currentStudent();
    return !!student && student.id === ref.scopeId;
  }

  const staff = await currentStaff();
  if (!staff) return false;

  if (ref.scopeType === "course") {
    if (await staffAssigned(staff.id, ref.scopeId, ref.session, ref.semester)) return true;
  }
  if (staff.subrole !== "hod") return false;

  const deptId = await scopeDepartmentId(ref.scopeType, ref.scopeId);
  return deptId === staff.departmentId;
}
