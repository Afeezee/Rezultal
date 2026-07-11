"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { staff, students } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";

export interface LinkResult {
  ok: boolean;
  message: string;
}

/**
 * Link a Clerk user id to an existing student record (found by matric no).
 * Admin-only. This is the pragmatic stand-in for a full account-provisioning
 * flow (e.g. a Clerk webhook on user creation) — out of scope for this build.
 */
export async function linkStudentAccount(
  _prev: LinkResult | null,
  formData: FormData,
): Promise<LinkResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  const matricNo = String(formData.get("matricNo") ?? "").trim();
  if (!clerkUserId || !matricNo) {
    return { ok: false, message: "Clerk user ID and matric number are required" };
  }

  const student = await db.query.students.findFirst({
    where: eq(students.matricNo, matricNo),
  });
  if (!student) return { ok: false, message: `No student found with matric ${matricNo}` };

  await db.update(students).set({ clerkUserId }).where(eq(students.id, student.id));
  revalidatePath("/admin/link");
  return { ok: true, message: `Linked ${matricNo} to ${clerkUserId}` };
}

/** Link a Clerk user id to an existing staff record (found by staff id). */
export async function linkStaffAccount(
  _prev: LinkResult | null,
  formData: FormData,
): Promise<LinkResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  const staffId = String(formData.get("staffId") ?? "").trim();
  if (!clerkUserId || !staffId) {
    return { ok: false, message: "Clerk user ID and staff ID are required" };
  }

  const row = await db.query.staff.findFirst({ where: eq(staff.id, staffId) });
  if (!row) return { ok: false, message: `No staff record with id ${staffId}` };

  await db.update(staff).set({ clerkUserId }).where(eq(staff.id, staffId));
  revalidatePath("/admin/link");
  return { ok: true, message: `Linked staff ${staffId} to ${clerkUserId}` };
}
