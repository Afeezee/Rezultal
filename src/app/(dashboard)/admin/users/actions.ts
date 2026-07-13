"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db";
import { collegeOfficers } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { upsertStaffRecord } from "@/lib/admin/roles";
import type { Role } from "@/lib/roles";

export interface UserActionResult {
  ok: boolean;
  message: string;
}

type Subrole = "lecturer" | "hod";

/** Set a user's coarse role; for staff, also (re)link their staff record. */
export async function setUserRole(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId: actorId } = await auth();

  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim() as Role;
  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const subrole = String(formData.get("subrole") ?? "").trim() as Subrole;
  const officerCollegeId = String(formData.get("officerCollegeId") ?? "").trim();

  if (!clerkUserId || !["student", "staff", "admin"].includes(role)) {
    return { ok: false, message: "A valid role is required" };
  }
  if (role === "staff" && (!departmentId || !["lecturer", "hod"].includes(subrole))) {
    return { ok: false, message: "Department and lecturer/HOD are required for staff" };
  }

  if (role === "staff") await upsertStaffRecord(clerkUserId, departmentId, subrole);

  // Optional college-officer scoping for admins.
  await db.delete(collegeOfficers).where(eq(collegeOfficers.clerkUserId, clerkUserId));
  if (role === "admin" && officerCollegeId) {
    await db.insert(collegeOfficers).values({ clerkUserId, collegeId: officerCollegeId });
  }

  const client = await clerkClient();
  const before = await client.users.getUser(clerkUserId);
  await client.users.updateUserMetadata(clerkUserId, { publicMetadata: { role, roleStatus: null } });

  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "role.changed",
    targetType: "user",
    targetId: clerkUserId,
    metadata: {
      previousRole: before.publicMetadata?.role ?? null,
      newRole: role,
      departmentId: role === "staff" ? departmentId : undefined,
      subrole: role === "staff" ? subrole : undefined,
      officerCollegeId: role === "admin" ? officerCollegeId || null : undefined,
    },
  });

  revalidatePath("/admin/users");
  return { ok: true, message: `Role set to ${role}` };
}
