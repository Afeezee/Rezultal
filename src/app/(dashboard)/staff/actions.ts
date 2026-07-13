"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { logAudit } from "@/lib/audit";

export interface RequestResult {
  ok: boolean;
  message: string;
}

/**
 * Self-service staff-access request: a default `student` account asks to
 * become staff (lecturer or HOD) in a given department. This never grants
 * access directly — it lands in the admin's pending-approval queue
 * (`/admin/requests`), matching the flow already advertised on the homepage.
 */
export async function submitStaffRequest(
  _prev: RequestResult | null,
  formData: FormData,
): Promise<RequestResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const subrole = String(formData.get("subrole") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!departmentId) return { ok: false, message: "Select your department" };
  if (subrole !== "lecturer" && subrole !== "hod") return { ok: false, message: "Select a role" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, {
    publicMetadata: {
      roleStatus: "pending_staff",
      staffRequest: { departmentId, subrole, note },
    },
  });

  await logAudit(db, {
    actorClerkUserId: userId,
    action: "staff.request_submitted",
    targetType: "user",
    targetId: userId,
    metadata: { departmentId, subrole },
  });

  revalidatePath("/staff");
  return { ok: true, message: "Request submitted — an admin will review it shortly." };
}

/** Withdraw a pending staff request so the user can resubmit with changes. */
export async function withdrawStaffRequest(
  _prev: RequestResult | null,
  _formData: FormData,
): Promise<RequestResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, {
    publicMetadata: { roleStatus: null, staffRequest: null },
  });
  revalidatePath("/staff");
  return { ok: true, message: "Request withdrawn." };
}
