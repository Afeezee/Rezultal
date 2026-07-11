"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db";
import { staff, students } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import type { Role } from "@/lib/roles";

export interface UserActionResult {
  ok: boolean;
  message: string;
}

type StaffSubrole = "lecturer" | "hod";

async function upsertStaffRecord(
  clerkUserId: string,
  departmentId: string,
  subrole: StaffSubrole,
) {
  const existing = await db.query.staff.findFirst({
    where: eq(staff.clerkUserId, clerkUserId),
  });
  if (existing) {
    await db
      .update(staff)
      .set({ departmentId, role: subrole })
      .where(eq(staff.id, existing.id));
  } else {
    await db.insert(staff).values({ clerkUserId, departmentId, role: subrole });
  }
}

/** Approve a pending staff-access request: assign department + subrole. */
export async function approveStaffRequest(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const subrole = String(formData.get("subrole") ?? "").trim() as StaffSubrole;
  if (!clerkUserId || !departmentId || !["lecturer", "hod"].includes(subrole)) {
    return { ok: false, message: "Department and role are required" };
  }

  await upsertStaffRecord(clerkUserId, departmentId, subrole);

  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkUserId, {
    // Clerk deep-merges publicMetadata; null deletes the stale request flag.
    publicMetadata: { role: "staff" satisfies Role, roleStatus: null },
  });

  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "role.approved",
    targetType: "user",
    targetId: clerkUserId,
    metadata: { departmentId, subrole },
  });

  revalidatePath("/admin/users");
  return { ok: true, message: "Approved as staff" };
}

/** Decline a pending staff-access request. */
export async function rejectStaffRequest(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user id" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { roleStatus: "rejected" },
  });

  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "role.rejected",
    targetType: "user",
    targetId: clerkUserId,
  });

  revalidatePath("/admin/users");
  return { ok: true, message: "Request declined" };
}

/** Change (or set) any user's coarse role. For "staff", also (re)links their staff record. */
export async function setUserRole(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim() as Role;
  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const subrole = String(formData.get("subrole") ?? "").trim() as StaffSubrole;

  if (!clerkUserId || !["student", "staff", "admin"].includes(role)) {
    return { ok: false, message: "A valid role is required" };
  }
  if (role === "staff" && (!departmentId || !["lecturer", "hod"].includes(subrole))) {
    return { ok: false, message: "Department and lecturer/HOD are required for staff" };
  }

  if (role === "staff") {
    await upsertStaffRecord(clerkUserId, departmentId, subrole);
  }

  const client = await clerkClient();
  const before = await client.users.getUser(clerkUserId);
  await client.users.updateUserMetadata(clerkUserId, {
    // Granting any role resolves an outstanding request/rejection flag.
    publicMetadata: { role, roleStatus: null },
  });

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
    },
  });

  revalidatePath("/admin/users");
  return { ok: true, message: `Role set to ${role}` };
}

/** Approve a student's matric claim: link the record and clear the claim. */
export async function approveMatricClaim(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user id" };

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  const matricNo = user.publicMetadata?.matricClaim;
  if (!matricNo) return { ok: false, message: "No pending matric claim on this user" };

  const record = await db.query.students.findFirst({
    where: eq(students.matricNo, matricNo),
  });
  if (!record) return { ok: false, message: `No student record for ${matricNo}` };
  if ((record.clerkUserId ?? "").startsWith("user_") && record.clerkUserId !== clerkUserId) {
    return { ok: false, message: `${matricNo} is already linked to another account` };
  }

  await db
    .update(students)
    .set({ clerkUserId })
    .where(eq(students.id, record.id));
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { matricClaim: null },
  });

  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "link_request.approved",
    targetType: "student",
    targetId: record.id,
    metadata: { matricNo, linkedTo: clerkUserId },
  });

  revalidatePath("/admin/users");
  return { ok: true, message: `Linked ${matricNo}` };
}

/** Decline a student's matric claim (clears it so they can re-try or contact admin). */
export async function rejectMatricClaim(
  _prev: UserActionResult | null,
  formData: FormData,
): Promise<UserActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, message: "Admin access required" };
  }
  const { userId: actorId } = await auth();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user id" };

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  const matricNo = user.publicMetadata?.matricClaim ?? null;

  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { matricClaim: null },
  });
  await logAudit(db, {
    actorClerkUserId: actorId ?? "system",
    action: "link_request.rejected",
    targetType: "user",
    targetId: clerkUserId,
    metadata: { matricNo },
  });

  revalidatePath("/admin/users");
  return { ok: true, message: "Claim declined" };
}
