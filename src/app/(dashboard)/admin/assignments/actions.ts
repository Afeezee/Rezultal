"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { courseAssignments, courses, departments, staff } from "@/db/schema";
import { adminCanAccessCollege, isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";

export interface AssignResult {
  ok: boolean;
  message: string;
}

const SESSION_RE = /^\d{4}\/\d{4}$/;

/** Resolve a course's department + college, for scope checks. */
async function courseScope(courseId: string) {
  const [row] = await db
    .select({ departmentId: courses.departmentId, collegeId: departments.collegeId })
    .from(courses)
    .innerJoin(departments, eq(departments.id, courses.departmentId))
    .where(eq(courses.id, courseId))
    .limit(1);
  return row ?? null;
}

/**
 * Admin/college-officer assignment of a lecturer to a course offering — the
 * college-scoped counterpart to the HOD's own `assignLecturer`. A college
 * officer may only act within their own college; a super-admin is
 * unrestricted.
 */
export async function adminAssignLecturer(
  _prev: AssignResult | null,
  formData: FormData,
): Promise<AssignResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId } = await auth();

  const courseId = String(formData.get("courseId") ?? "").trim();
  const staffId = String(formData.get("staffId") ?? "").trim();
  const session = String(formData.get("session") ?? "").trim();
  const semester = String(formData.get("semester") ?? "").trim();

  if (!courseId || !staffId) return { ok: false, message: "Course and lecturer are required" };
  if (!SESSION_RE.test(session)) return { ok: false, message: 'Session must look like "2024/2025"' };
  if (semester !== "first" && semester !== "second") return { ok: false, message: "Invalid semester" };

  const scope = await courseScope(courseId);
  if (!scope) return { ok: false, message: "Course not found" };
  if (!(await adminCanAccessCollege(scope.collegeId))) {
    return { ok: false, message: "You can only assign within your own college" };
  }

  const [lect] = await db
    .select({ departmentId: staff.departmentId })
    .from(staff)
    .where(eq(staff.id, staffId))
    .limit(1);
  if (!lect || lect.departmentId !== scope.departmentId) {
    return { ok: false, message: "That lecturer isn't in this course's department" };
  }

  const [existing] = await db
    .select({ id: courseAssignments.id })
    .from(courseAssignments)
    .where(
      and(
        eq(courseAssignments.courseId, courseId),
        eq(courseAssignments.staffId, staffId),
        eq(courseAssignments.session, session),
        eq(courseAssignments.semester, semester as "first" | "second"),
      ),
    )
    .limit(1);
  if (existing) return { ok: true, message: "Already assigned" };

  await db.insert(courseAssignments).values({
    courseId,
    staffId,
    session,
    semester: semester as "first" | "second",
  });
  await logAudit(db, {
    actorClerkUserId: userId ?? "system",
    action: "course.lecturer_assigned",
    targetType: "course",
    targetId: courseId,
    metadata: { staffId, session, semester, via: "admin" },
  });

  revalidatePath("/admin/assignments");
  return { ok: true, message: `Assigned for ${session} (${semester})` };
}

export async function adminRemoveAssignment(
  _prev: AssignResult | null,
  formData: FormData,
): Promise<AssignResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId } = await auth();

  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  if (!assignmentId) return { ok: false, message: "Missing assignment id" };

  const [row] = await db
    .select({ id: courseAssignments.id, courseId: courseAssignments.courseId })
    .from(courseAssignments)
    .where(eq(courseAssignments.id, assignmentId))
    .limit(1);
  if (!row) return { ok: false, message: "Assignment not found" };

  const scope = await courseScope(row.courseId);
  if (!scope || !(await adminCanAccessCollege(scope.collegeId))) {
    return { ok: false, message: "You can only manage assignments within your own college" };
  }

  await db.delete(courseAssignments).where(eq(courseAssignments.id, assignmentId));
  await logAudit(db, {
    actorClerkUserId: userId ?? "system",
    action: "course.lecturer_removed",
    targetType: "course",
    targetId: row.courseId,
    metadata: { assignmentId, via: "admin" },
  });
  revalidatePath("/admin/assignments");
  return { ok: true, message: "Assignment removed" };
}
