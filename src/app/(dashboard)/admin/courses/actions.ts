"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { enrolments, students, teachingAssignments } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";

export interface CourseActionResult {
  ok: boolean;
  message: string;
}

const SESSION_RE = /^\d{4}\/\d{4}$/;

function parseOffering(formData: FormData) {
  const session = String(formData.get("session") ?? "").trim();
  const semester = String(formData.get("semester") ?? "").trim();
  if (!SESSION_RE.test(session)) {
    throw new Error('Session must look like "2024/2025"');
  }
  if (semester !== "first" && semester !== "second") {
    throw new Error("Semester must be first or second");
  }
  return { session, semester: semester as "first" | "second" };
}

/** Assign a lecturer (or HOD) to teach a course offering. */
export async function assignLecturer(
  _prev: CourseActionResult | null,
  formData: FormData,
): Promise<CourseActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const staffId = String(formData.get("staffId") ?? "").trim();
  if (!courseId || !staffId) return { ok: false, message: "Course and lecturer are required" };

  let offering;
  try {
    offering = parseOffering(formData);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }

  const existing = await db.query.teachingAssignments.findFirst({
    where: and(
      eq(teachingAssignments.staffId, staffId),
      eq(teachingAssignments.courseId, courseId),
      eq(teachingAssignments.session, offering.session),
      eq(teachingAssignments.semester, offering.semester),
    ),
  });
  if (existing) {
    return { ok: true, message: "Already assigned to this offering" };
  }

  await db.insert(teachingAssignments).values({ staffId, courseId, ...offering });
  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "course.lecturer_assigned",
    targetType: "course",
    targetId: courseId,
    metadata: { staffId, ...offering },
  });

  revalidatePath("/admin/courses");
  return { ok: true, message: `Assigned for ${offering.session} (${offering.semester} semester)` };
}

/** Remove a lecturer from a course offering. */
export async function removeAssignment(
  _prev: CourseActionResult | null,
  formData: FormData,
): Promise<CourseActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const assignmentId = String(formData.get("assignmentId") ?? "").trim();
  if (!assignmentId) return { ok: false, message: "Missing assignment id" };

  const row = await db.query.teachingAssignments.findFirst({
    where: eq(teachingAssignments.id, assignmentId),
  });
  if (!row) return { ok: false, message: "Assignment not found" };

  await db.delete(teachingAssignments).where(eq(teachingAssignments.id, assignmentId));
  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "course.lecturer_removed",
    targetType: "course",
    targetId: row.courseId,
    metadata: { staffId: row.staffId, session: row.session, semester: row.semester },
  });

  revalidatePath("/admin/courses");
  return { ok: true, message: "Assignment removed" };
}

/** Enrol every student in a class (cohort) into a course offering. */
export async function enrolClass(
  _prev: CourseActionResult | null,
  formData: FormData,
): Promise<CourseActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const courseId = String(formData.get("courseId") ?? "").trim();
  const classId = String(formData.get("classId") ?? "").trim();
  if (!courseId || !classId) return { ok: false, message: "Course and class are required" };

  let offering;
  try {
    offering = parseOffering(formData);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }

  const cohort = await db.query.students.findMany({
    where: eq(students.classId, classId),
  });
  if (cohort.length === 0) {
    return { ok: false, message: "That class has no students" };
  }

  const cohortIds = cohort.map((s) => s.id);
  const already = await db
    .select({ studentId: enrolments.studentId })
    .from(enrolments)
    .where(
      and(
        eq(enrolments.courseId, courseId),
        eq(enrolments.session, offering.session),
        eq(enrolments.semester, offering.semester),
        inArray(enrolments.studentId, cohortIds),
      ),
    );
  const enrolledIds = new Set(already.map((e) => e.studentId));
  const toEnrol = cohortIds.filter((id) => !enrolledIds.has(id));

  if (toEnrol.length > 0) {
    await db.insert(enrolments).values(
      toEnrol.map((studentId) => ({ studentId, courseId, ...offering })),
    );
  }
  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "course.class_enrolled",
    targetType: "course",
    targetId: courseId,
    metadata: { classId, ...offering, enrolled: toEnrol.length, skipped: enrolledIds.size },
  });

  revalidatePath("/admin/courses");
  return {
    ok: true,
    message: `Enrolled ${toEnrol.length} student(s)${enrolledIds.size ? ` (${enrolledIds.size} already enrolled)` : ""}`,
  };
}
