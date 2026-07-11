import { redirect } from "next/navigation";
import { getRole, roleHome } from "@/lib/roles";

// Neutral entry point after sign-in: bounce each user to their role's home.
export default async function DashboardIndex() {
  const role = await getRole();
  redirect(role ? roleHome[role] : "/onboarding");
}
