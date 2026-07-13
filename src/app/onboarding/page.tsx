import { auth, clerkClient } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getRole, roleHome, type Role } from "@/lib/roles";
import { db } from "@/db";
import { logAudit } from "@/lib/audit";
import { ClaimRefresh } from "@/components/ClaimRefresh";

// First-time flow: every new account is automatically assigned the `student`
// role. Actual students then ask an admin to link their matric number;
// lecturers/HODs (and any other staff) request a role upgrade from their
// dashboard, which lands in the admin's pending-approval queue. No
// self-service role selection.
export default async function OnboardingPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  // Session claim already has a role → nothing to do here.
  const claimRole = await getRole();
  if (claimRole) redirect(roleHome[claimRole]);

  // The claim can lag behind publicMetadata by up to a token refresh, so check
  // the source of truth directly before assigning anything.
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const metaRole = user.publicMetadata?.role as Role | undefined;

  if (!metaRole) {
    await client.users.updateUserMetadata(userId, {
      publicMetadata: { role: "student" satisfies Role },
    });
    await logAudit(db, {
      actorClerkUserId: userId,
      action: "role.auto_assigned",
      targetType: "user",
      targetId: userId,
      metadata: {
        role: "student",
        email:
          user.primaryEmailAddress?.emailAddress ??
          user.emailAddresses[0]?.emailAddress ??
          null,
      },
    });
  }

  const destination = roleHome[metaRole ?? "student"];

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <ClaimRefresh to={destination} />
      <div className="animate-fade-in-up max-w-md space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand to-brand-2">
          <span className="h-3 w-3 animate-ping rounded-full bg-white/90" />
        </div>
        <h1 className="text-2xl font-semibold">Setting up your account…</h1>
        <p className="text-black/60 dark:text-white/60">
          You&apos;re being signed in as a student. If you&apos;re a lecturer,
          HOD, or other staff, you can request an upgrade from your dashboard
          in a moment.
        </p>
      </div>
    </main>
  );
}
