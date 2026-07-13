"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { courseAssignments, courses, staff } from "@/db/schema";
import { currentStaff } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";

export interface AssignResult {
  ok: boolean;
  message: string;
}

const SESSION_RE = /^\d{4}\/\d{4}$/;

/** Verify the acting user is the HOD of the course's department. */
async function requireHodForCourse(courseId: string) {
  const me = await currentStaff();
  if (!me || me.subrole !== "hod") return { ok: false as const, message: "HOD access required" };
  const [course] = await db
    .select({ departmentId: courses.departmentId })
    .from(courses)
    .where(eq(courses.id, courseId))
    .limit(1);
  if (!course) return { ok: false as const, message: "Course not found" };
  if (course.departmentId !== me.departmentId) {
    return { ok: false as const, message: "You can only assign within your own department" };
  }
  return { ok: true as const, me };
}

export async function assignLecturer(
  _prev: AssignResult | null,
  formData: FormData,
): Promise<AssignResult> {
  const { userId } = await auth();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const staffId = String(formData.get("staffId") ?? "").trim();
  const session = String(formData.get("session") ?? "").trim();
  const semester = String(formData.get("semester") ?? "").trim();

  if (!courseId || !staffId) return { ok: false, message: "Course and lecturer are required" };
  if (!SESSION_RE.test(session)) return { ok: false, message: 'Session must look like "2024/2025"' };
  if (semester !== "first" && semester !== "second") return { ok: false, message: "Invalid semester" };

  const guard = await requireHodForCourse(courseId);
  if (!guard.ok) return guard;

  // Lecturer must be in the HOD's department.
  const [lect] = await db
    .select({ departmentId: staff.departmentId })
    .from(staff)
    .where(eq(staff.id, staffId))
    .limit(1);
  if (!lect || lect.departmentId !== guard.me.departmentId) {
    return { ok: false, message: "That lecturer isn't in your department" };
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
    metadata: { staffId, session, semester },
  });

  revalidatePath("/staff/assignments");
  return { ok: true, message: `Assigned for ${session} (${semester})` };
}

export async function removeAssignment(
  _prev: AssignResult | null,
  formData: FormData,
): Promise<AssignResult> {
  const { userId } = await auth();
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  if (!assignmentId) return { ok: false, message: "Missing assignment id" };

  const [row] = await db
    .select({ id: courseAssignments.id, courseId: courseAssignments.courseId })
    .from(courseAssignments)
    .where(eq(courseAssignments.id, assignmentId))
    .limit(1);
  if (!row) return { ok: false, message: "Assignment not found" };

  const guard = await requireHodForCourse(row.courseId);
  if (!guard.ok) return guard;

  await db.delete(courseAssignments).where(eq(courseAssignments.id, assignmentId));
  await logAudit(db, {
    actorClerkUserId: userId ?? "system",
    action: "course.lecturer_removed",
    targetType: "course",
    targetId: row.courseId,
    metadata: { assignmentId },
  });
  revalidatePath("/staff/assignments");
  return { ok: true, message: "Assignment removed" };
}
