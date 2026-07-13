"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { db } from "@/db";
import { collegeOfficers, students } from "@/db/schema";
import { isCurrentUserAdmin } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { upsertStaffRecord } from "@/lib/admin/roles";
import { findOrCreateCohort } from "@/lib/org/query";

export interface RequestActionResult {
  ok: boolean;
  message: string;
}

async function guardAdmin(): Promise<{ ok: true; actorId: string } | { ok: false; message: string }> {
  if (!(await isCurrentUserAdmin())) return { ok: false, message: "Admin access required" };
  const { userId } = await auth();
  return { ok: true, actorId: userId ?? "system" };
}

/** Approve a student's self-claim: link an existing unlinked record, or create one. */
export async function approveStudentClaim(
  _prev: RequestActionResult | null,
  formData: FormData,
): Promise<RequestActionResult> {
  const guard = await guardAdmin();
  if (!guard.ok) return guard;

  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user" };

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  const claim = user.publicMetadata?.studentClaimDetails;
  if (!claim) return { ok: false, message: "No pending claim for this user" };

  const [existing] = await db
    .select({ id: students.id, clerkUserId: students.clerkUserId })
    .from(students)
    .where(sql`lower(${students.matricNo}) = lower(${claim.matricNo})`)
    .limit(1);

  if (existing) {
    if (existing.clerkUserId) {
      return { ok: false, message: "That matric number is already linked to another account" };
    }
    await db.update(students).set({ clerkUserId }).where(eq(students.id, existing.id));
  } else {
    const cohortId = await findOrCreateCohort(db, claim.departmentId, claim.level, claim.session);
    await db.insert(students).values({
      clerkUserId,
      matricNo: claim.matricNo,
      name: claim.name,
      level: claim.level,
      departmentId: claim.departmentId,
      cohortId,
      email: claim.email ?? null,
    });
  }

  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { matricClaim: null, studentClaimDetails: null },
  });

  await logAudit(db, {
    actorClerkUserId: guard.actorId,
    action: "account.claim_approved",
    targetType: "student",
    targetId: clerkUserId,
    metadata: { matricNo: claim.matricNo, createdNew: !existing },
  });

  revalidatePath("/admin/requests");
  return { ok: true, message: existing ? "Linked to existing record" : "New student record created" };
}

export async function rejectStudentClaim(
  _prev: RequestActionResult | null,
  formData: FormData,
): Promise<RequestActionResult> {
  const guard = await guardAdmin();
  if (!guard.ok) return guard;

  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { matricClaim: null, studentClaimDetails: null },
  });

  await logAudit(db, {
    actorClerkUserId: guard.actorId,
    action: "account.claim_rejected",
    targetType: "user",
    targetId: clerkUserId,
  });

  revalidatePath("/admin/requests");
  return { ok: true, message: "Claim rejected" };
}

export async function approveStaffRequest(
  _prev: RequestActionResult | null,
  formData: FormData,
): Promise<RequestActionResult> {
  const guard = await guardAdmin();
  if (!guard.ok) return guard;

  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user" };

  const client = await clerkClient();
  const user = await client.users.getUser(clerkUserId);
  const request = user.publicMetadata?.staffRequest;
  if (!request) return { ok: false, message: "No pending request for this user" };

  await upsertStaffRecord(clerkUserId, request.departmentId, request.subrole);
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { role: "staff", roleStatus: null, staffRequest: null },
  });

  await logAudit(db, {
    actorClerkUserId: guard.actorId,
    action: "staff.request_approved",
    targetType: "user",
    targetId: clerkUserId,
    metadata: { departmentId: request.departmentId, subrole: request.subrole },
  });

  revalidatePath("/admin/requests");
  return { ok: true, message: `Granted ${request.subrole}` };
}

export async function rejectStaffRequest(
  _prev: RequestActionResult | null,
  formData: FormData,
): Promise<RequestActionResult> {
  const guard = await guardAdmin();
  if (!guard.ok) return guard;

  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!clerkUserId) return { ok: false, message: "Missing user" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { roleStatus: "rejected", staffRequest: null },
  });

  await logAudit(db, {
    actorClerkUserId: guard.actorId,
    action: "staff.request_rejected",
    targetType: "user",
    targetId: clerkUserId,
  });

  revalidatePath("/admin/requests");
  return { ok: true, message: "Request rejected" };
}

/** Quick-assign (or clear) the college officer for one college. */
export async function setCollegeOfficer(
  _prev: RequestActionResult | null,
  formData: FormData,
): Promise<RequestActionResult> {
  const guard = await guardAdmin();
  if (!guard.ok) return guard;

  const collegeId = String(formData.get("collegeId") ?? "").trim();
  const clerkUserId = String(formData.get("clerkUserId") ?? "").trim();
  if (!collegeId) return { ok: false, message: "Missing college" };

  await db.delete(collegeOfficers).where(eq(collegeOfficers.collegeId, collegeId));

  if (clerkUserId) {
    // An officer can only be scoped to one college at a time.
    await db.delete(collegeOfficers).where(eq(collegeOfficers.clerkUserId, clerkUserId));
    await db.insert(collegeOfficers).values({ clerkUserId, collegeId });

    const client = await clerkClient();
    const user = await client.users.getUser(clerkUserId);
    if (user.publicMetadata?.role !== "admin") {
      await client.users.updateUserMetadata(clerkUserId, { publicMetadata: { role: "admin" } });
    }
  }

  await logAudit(db, {
    actorClerkUserId: guard.actorId,
    action: clerkUserId ? "college.officer_assigned" : "college.officer_cleared",
    targetType: "college",
    targetId: collegeId,
    metadata: { clerkUserId: clerkUserId || null },
  });

  revalidatePath("/admin/requests");
  return { ok: true, message: clerkUserId ? "Officer assigned" : "Officer cleared" };
}
