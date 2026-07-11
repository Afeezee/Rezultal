import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import type { Role } from "@/types/globals";

export type { Role };

/** Landing route for each role after sign-in. */
export const roleHome: Record<Role, string> = {
  student: "/student",
  staff: "/staff",
  admin: "/admin",
};

/** Read the current user's role from the Clerk session claims, or null. */
export async function getRole(): Promise<Role | null> {
  const { sessionClaims } = await auth();
  return sessionClaims?.role ?? null;
}

/**
 * Server-side guard for pages/route handlers. Redirects to sign-in if
 * unauthenticated, or to the user's own home if their role isn't allowed here.
 * Returns the resolved role for convenience.
 */
export async function requireRole(...allowed: Role[]): Promise<Role> {
  const { userId, sessionClaims } = await auth();
  if (!userId) redirect("/sign-in");

  const role = sessionClaims?.role ?? null;
  if (!role) redirect("/onboarding");
  if (!allowed.includes(role)) redirect(roleHome[role]);

  return role;
}
