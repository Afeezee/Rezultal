"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { courses } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";

export interface CourseResult {
  ok: boolean;
  message: string;
}

/** Admin creates a catalogue course. */
export async function createCourse(
  _prev: CourseResult | null,
  formData: FormData,
): Promise<CourseResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId } = await auth();

  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const title = String(formData.get("title") ?? "").trim();
  const creditUnits = Number(formData.get("creditUnits"));
  const level = Number(formData.get("level"));
  const semester = String(formData.get("semester") ?? "").trim();

  if (!departmentId || !code || !title) {
    return { ok: false, message: "Department, code, and title are required" };
  }
  if (!Number.isInteger(creditUnits) || creditUnits < 1 || creditUnits > 12) {
    return { ok: false, message: "Credit units must be 1–12" };
  }
  if (![100, 200, 300, 400, 500, 600].includes(level)) {
    return { ok: false, message: "Level must be 100–600" };
  }
  if (semester !== "first" && semester !== "second") {
    return { ok: false, message: "Semester must be first or second" };
  }

  const [existing] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.code, code))
    .limit(1);
  if (existing) return { ok: false, message: `Course ${code} already exists` };

  await db.insert(courses).values({
    departmentId,
    code,
    title,
    creditUnits,
    level,
    semester: semester as "first" | "second",
  });
  await logAudit(db, {
    actorClerkUserId: userId ?? "system",
    action: "course.created",
    targetType: "course",
    targetId: code,
    metadata: { departmentId, level, semester, creditUnits },
  });

  revalidatePath("/admin/courses");
  return { ok: true, message: `Created ${code}` };
}

/** Admin deletes a catalogue course (only if nothing depends on it). */
export async function deleteCourse(
  _prev: CourseResult | null,
  formData: FormData,
): Promise<CourseResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId } = await auth();
  const courseId = String(formData.get("courseId") ?? "").trim();
  if (!courseId) return { ok: false, message: "Missing course id" };

  try {
    await db.delete(courses).where(eq(courses.id, courseId));
  } catch {
    return { ok: false, message: "Can't delete — this course has enrolments or assignments" };
  }
  await logAudit(db, {
    actorClerkUserId: userId ?? "system",
    action: "course.deleted",
    targetType: "course",
    targetId: courseId,
  });
  revalidatePath("/admin/courses");
  return { ok: true, message: "Course deleted" };
}
