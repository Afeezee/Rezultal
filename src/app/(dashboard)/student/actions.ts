"use server";

import { sql } from "drizzle-orm";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { students } from "@/db/schema";
import { logAudit } from "@/lib/audit";
import { normalizeMatric } from "@/lib/ingest/matching";

export interface RequestResult {
  ok: boolean;
  message: string;
}

/** True when a stored clerk_user_id is a real Clerk account (not a seed placeholder). */
function isRealClerkId(id: string | null): boolean {
  return !!id && id.startsWith("user_");
}

/**
 * A student claims their matric number.
 *
 * - If the student record's email on file matches the signed-in email, the
 *   link is verified and applied INSTANTLY — dashboard on next render.
 * - Otherwise the claim is stored (publicMetadata.matricClaim) for one-click
 *   admin approval; the student sees a pending notice.
 *
 * Self-claiming never overwrites a record already linked to a real account.
 */
export async function claimMatric(
  _prev: RequestResult | null,
  formData: FormData,
): Promise<RequestResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const raw = String(formData.get("matricNo") ?? "").trim();
  if (!raw) return { ok: false, message: "Enter your matric number" };
  const normalized = normalizeMatric(raw);

  const record = await db.query.students.findFirst({
    where: sql`upper(replace(${students.matricNo}, ' ', '')) = ${normalized}`,
  });
  if (!record) {
    return {
      ok: false,
      message: `No student record found for "${raw}". Check the number, or contact the registry if it's definitely correct.`,
    };
  }
  if (isRealClerkId(record.clerkUserId) && record.clerkUserId !== userId) {
    return {
      ok: false,
      message:
        "That matric number is already linked to another account. If it's yours, contact the admin office.",
    };
  }

  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const myEmails = user.emailAddresses.map((e) => e.emailAddress.toLowerCase());

  // Verified fast path: email on record matches the signed-in account.
  if (record.email && myEmails.includes(record.email.toLowerCase())) {
    await db
      .update(students)
      .set({ clerkUserId: userId })
      .where(sql`${students.id} = ${record.id}`);
    await client.users.updateUserMetadata(userId, {
      publicMetadata: { matricClaim: null },
    });
    await logAudit(db, {
      actorClerkUserId: userId,
      action: "account.self_linked",
      targetType: "student",
      targetId: record.id,
      metadata: { matricNo: record.matricNo, verifiedBy: "email match" },
    });
    revalidatePath("/student");
    return { ok: true, message: "Verified! Loading your results…" };
  }

  // Fallback: park the claim for one-click admin approval.
  await client.users.updateUserMetadata(userId, {
    publicMetadata: { matricClaim: record.matricNo },
  });
  await logAudit(db, {
    actorClerkUserId: userId,
    action: "link_request.created",
    targetType: "student",
    targetId: record.id,
    metadata: { matricNo: record.matricNo, email: myEmails[0] ?? null },
  });
  revalidatePath("/student");
  return {
    ok: true,
    message:
      "Claim submitted — an admin will verify it shortly. Your results appear here as soon as it's approved.",
  };
}

/**
 * A signed-in user (auto-assigned `student` on first sign-in) flags that they
 * are actually a lecturer/HOD/other staff. Marks them `pending_staff`, which
 * puts them in the admin Users page's approval queue. The admin picks their
 * department and lecturer/HOD subrole on approval.
 */
export async function requestStaffAccess(): Promise<RequestResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Not signed in" };

  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const status = user.publicMetadata?.roleStatus;
  if (status === "pending_staff") {
    return { ok: true, message: "Your request is already pending admin approval." };
  }

  await client.users.updateUserMetadata(userId, {
    publicMetadata: { roleStatus: "pending_staff" },
  });
  await logAudit(db, {
    actorClerkUserId: userId,
    action: "role_request.created",
    targetType: "user",
    targetId: userId,
    metadata: {
      email:
        user.primaryEmailAddress?.emailAddress ??
        user.emailAddresses[0]?.emailAddress ??
        null,
    },
  });

  revalidatePath("/student");
  return {
    ok: true,
    message: "Request sent — an admin will review it and assign your department.",
  };
}
