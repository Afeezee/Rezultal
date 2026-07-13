"use server";

import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { logAudit } from "@/lib/audit";

export interface ClaimResult {
  ok: boolean;
  message: string;
}

const MATRIC_RE = /^[A-Z0-9/]{4,}$/i;
const SESSION_RE = /^\d{4}\/\d{4}$/;

/**
 * Student self-claim: the student types their own details (used when
 * auto-link-by-email didn't find a match). This never links the account
 * directly — it stores the claim on the user's own Clerk metadata, pending
 * an admin's review, who either links it to an existing imported record or
 * creates a brand-new one.
 */
export async function submitStudentClaim(
  _prev: ClaimResult | null,
  formData: FormData,
): Promise<ClaimResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const matricNo = String(formData.get("matricNo") ?? "").trim().toUpperCase();
  const name = String(formData.get("name") ?? "").trim();
  const departmentId = String(formData.get("departmentId") ?? "").trim();
  const level = Number(formData.get("level"));
  const session = String(formData.get("session") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim() || null;

  if (!MATRIC_RE.test(matricNo)) return { ok: false, message: "Enter a valid matric number" };
  if (!name) return { ok: false, message: "Enter your full name" };
  if (!departmentId) return { ok: false, message: "Select your department" };
  if (![100, 200, 300, 400, 500].includes(level)) return { ok: false, message: "Select your level" };
  if (!SESSION_RE.test(session)) return { ok: false, message: 'Session must look like "2024/2025"' };

  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, {
    publicMetadata: {
      matricClaim: matricNo,
      studentClaimDetails: { matricNo, name, departmentId, level, email, session },
    },
  });

  await logAudit(db, {
    actorClerkUserId: userId,
    action: "account.claim_submitted",
    targetType: "user",
    targetId: userId,
    metadata: { matricNo, departmentId, level, session },
  });

  revalidatePath("/student");
  return { ok: true, message: "Claim submitted — an admin will review it shortly." };
}

/** Withdraw a pending claim so the student can resubmit with corrections. */
export async function withdrawStudentClaim(
  _prev: ClaimResult | null,
  _formData: FormData,
): Promise<ClaimResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const client = await clerkClient();
  await client.users.updateUserMetadata(userId, {
    publicMetadata: { matricClaim: null, studentClaimDetails: null },
  });
  revalidatePath("/student");
  return { ok: true, message: "Claim withdrawn." };
}
